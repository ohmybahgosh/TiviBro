/* The Remote widget: TiviBro's remote on the phone's home screen, for its own TV (WidgetTvs: picked when it's added,
   or by tapping the TV's name on it).
   Laid out like a real remote: the arrows on a ring round OK, volume and channel as up-and-down rockers.  Its layout
   follows its size (layout()), so the buttons grow with it instead of the gaps: the smallest (arrows, rockers, Back),
   wide (a 4 x 2 spot), tall, and stretched taller still (widget_remote_tall: what's on, four quick buttons from the
   app's Remote with their state, and a 123 key that swaps those for the number pad).  Each button sends one
   press, as the app's Remote does (TiviBro is opened on the TV when a key needs it); Home, the menu and the guide are
   TiviBro's own; the TV button opens TiviBro.  Power turns the TV on and opens TiviBro when the TV doesn't answer,
   and turns it off when it does. */
package app.tivibro.phone.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import android.widget.Toast
import org.json.JSONObject
import app.tivibro.phone.ui.QUICK_SHEETS
import app.tivibro.phone.ui.QuickItem
import app.tivibro.phone.ui.QuickNow
import app.tivibro.phone.ui.QuickPrefs
import app.tivibro.phone.I18n
import app.tivibro.phone.R
import app.tivibro.phone.data.TvStore
import app.tivibro.phone.proto.Pairing
import app.tivibro.phone.proto.TvClient
import app.tivibro.phone.tr
import app.tivibro.phone.work.TvReach
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class RemoteWidget : AppWidgetProvider() {
    override fun onUpdate(ctx: Context, wm: AppWidgetManager, ids: IntArray) = ids.forEach { draw(ctx, wm, it) }
    // Resized: the layout for the new size.
    override fun onAppWidgetOptionsChanged(ctx: Context, wm: AppWidgetManager, id: Int, o: android.os.Bundle) = draw(ctx, wm, id)
    override fun onDeleted(ctx: Context, ids: IntArray) = WidgetTvs.forget(ctx, ids)

    // One button: a key, the TV's volume, or power.  In TvReach's scope (a receiver is let go of within seconds), one at a time.
    // From WidgetTaps (the buttons' own receiver, which other apps can't reach).
    internal fun press(app: Context, b: String, widget: Int) {
        I18n.ensure(app)
        // The TV's name: the next paired TV for this widget (a widget can't be long-pressed for anything of its own).
        if (b == "tv") {
            val n = WidgetTvs.next(app, widget)
            Toast.makeText(app, if (n != null) tr("This remote is now for {x}", "x" to n.name) else tr("Pair another TV in the app to switch between them"), Toast.LENGTH_SHORT).show()
            drawAll(app)
            return
        }
        val tv = WidgetTvs.get(app, widget)
        if (tv == null) { Toast.makeText(app, tr("Pair a TV in the app"), Toast.LENGTH_LONG).show(); return }
        TvReach.scope.launch {
            val msg = runCatching {
                when (b) {
                    "volup" -> { TvClient(tv, 4000).volume("up"); null }
                    "voldown" -> { TvClient(tv, 4000).volume("down"); null }
                    "mute" -> { TvClient(tv, 4000).volume("mute"); null }
                    "power" -> power(app, tv)
                    "pad" -> { app.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("pad", !padShown(app)).apply(); withContext(Dispatchers.Main) { drawAll(app) }; null }
                    "q0", "q1", "q2", "q3" -> quick(app, tv, b.removePrefix("q").toInt())
                    "hold" -> { TvClient(tv, 4000).key("hold"); null }      // Hold OK: a widget's button can't be held
                    "open" -> { TvReach.up(app, tv); TvClient(tv).open(); null }
                    "a:live", "a:menu", "a:guide" -> { TvClient(tv, 4000).action(b.removePrefix("a:")); null }
                    else -> { TvClient(tv, 4000).key(b); null }
                }
            }.getOrElse { tr("{x} didn't answer.  Is the phone on the same network?", "x" to tv.name) }
            if (msg != null) withContext(Dispatchers.Main) { Toast.makeText(app, msg, Toast.LENGTH_SHORT).show() }
            // A tall widget shows what's on and the quick buttons' state: a moment later, as the TV changes (a new channel).
            if (b != "pad" && b != "power" && hasTall(app)) { kotlinx.coroutines.delay(1_500); refresh(app, tv) }
        }
    }

    /* A quick button of the tall widget ([n]: its place): what the app's Remote does with it, without a sheet.  Dialogue
       boost and the sleep timer go on (high, 30 minutes) or off; the ones with a choice to make (audio, sync, rewind,
       picture, quality) open the app's Remote; the rest act at once (record, Multiview, captions...). */
    private suspend fun quick(app: Context, tv: app.tivibro.phone.proto.Tv, n: Int): String? {
        val q = cachedQuick(app, tv.id).getOrNull(n) ?: return null
        val c = TvClient(tv, 6000)
        val args = when (q.id) {
            "dialog" -> JSONObject().put("id", q.id).put("set", JSONObject().put("level", if (q.on) "off" else "high"))
            "sleep" -> JSONObject().put("id", q.id).put("set", JSONObject().put("min", if (q.on) 0 else 30))
            in QUICK_SHEETS -> { withContext(Dispatchers.Main) { openApp(app) }; return null }
            else -> JSONObject().put("id", q.id).put("run", true)
        }
        c.ask("quick", args, noOpen = true)
        return null
    }

    private fun openApp(app: Context) {
        app.packageManager.getLaunchIntentForPackage(app.packageName)?.let { app.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
    }

    // Power: off when the TV answers; otherwise on (Wake-on-LAN, Bluetooth when allowed) and TiviBro opened.
    private suspend fun power(app: Context, tv: app.tivibro.phone.proto.Tv): String {
        val on = runCatching { Pairing.hello(tv.host, tv.port, 1500); true }.getOrDefault(false)
        // A box answers while it sleeps, and wakes when asked to open TiviBro; awake, no app can turn it off.
        if (on && tv.box) {
            val i = TvClient(tv, 5000).info()
            if (i.optString("power") == "Active Standby") { TvClient(tv, 5000).open(); return tr("Turning on {x}…", "x" to tv.name) }
            if (!i.optBoolean("off")) return tr("This TV can't be turned off from here.")
        }
        if (on) { TvClient(tv, 5000).powerOff(); return tr("Turning {x} off", "x" to tv.name) }
        withContext(Dispatchers.Main) { Toast.makeText(app, tr("Turning on {x}…", "x" to tv.name), Toast.LENGTH_SHORT).show() }
        return if (TvReach.up(app, tv) && runCatching { TvClient(tv).open() }.isSuccess) tr("Opened") else tr("{x} didn't answer.  Is the phone on the same network?", "x" to tv.name)
    }

    companion object {
        const val PRESS = "app.tivibro.phone.REMOTE_PRESS"
        /** The tall widget's kept answers (what's on, its four quick buttons) and whether the number pad is out. */
        private const val PREFS = "remote_widget"
        private val QUICK_VIEWS = listOf(Triple(R.id.rw_q0, R.id.rw_q0_l, R.id.rw_q0_v), Triple(R.id.rw_q1, R.id.rw_q1_l, R.id.rw_q1_v),
            Triple(R.id.rw_q2, R.id.rw_q2_l, R.id.rw_q2_v), Triple(R.id.rw_q3, R.id.rw_q3_l, R.id.rw_q3_v))
        /** Each button, and what it sends ("power", "volup", "voldown", "mute", "open", an action "a:..." or a key TiviBro's
         *  phone API takes).  A layout without a button leaves it out (RemoteViews skips a view it doesn't find). */
        private val BUTTONS = listOf(
            R.id.rw_power to "power", R.id.rw_mute to "mute", R.id.rw_up to "up", R.id.rw_down to "down", R.id.rw_left to "left", R.id.rw_right to "right",
            R.id.rw_ok to "ok", R.id.rw_back to "back", R.id.rw_play to "playpause", R.id.rw_info to "info", R.id.rw_volup to "volup", R.id.rw_voldown to "voldown",
            R.id.rw_chup to "chup", R.id.rw_chdown to "chdown", R.id.rw_red to "red", R.id.rw_green to "green", R.id.rw_yellow to "yellow", R.id.rw_blue to "blue",
            R.id.rw_open to "open", R.id.rw_home to "a:home", R.id.rw_menu to "a:menu", R.id.rw_guide to "a:guide", R.id.rw_rew to "rew", R.id.rw_ff to "ff",
            R.id.rw_n0 to "num0", R.id.rw_n1 to "num1", R.id.rw_n2 to "num2", R.id.rw_n3 to "num3", R.id.rw_n4 to "num4",
            R.id.rw_n5 to "num5", R.id.rw_n6 to "num6", R.id.rw_n7 to "num7", R.id.rw_n8 to "num8", R.id.rw_n9 to "num9",
            R.id.rw_pad to "pad", R.id.rw_q0 to "q0", R.id.rw_q1 to "q1", R.id.rw_q2 to "q2", R.id.rw_q3 to "q3",
            R.id.rw_hold to "hold", R.id.rw_name to "tv")

        /** The layout for a widget [w] x [h] dp (as the phone holds it upright).  Pure, for tests. */
        fun layoutFor(w: Int, h: Int): Int = when {
            h in 1 until 200 -> R.layout.widget_remote_small
            h >= 600 && w >= 300 -> R.layout.widget_remote_tall
            w > 0 && (w >= h * 1.15 || h < 470) -> R.layout.widget_remote_wide
            else -> R.layout.widget_remote
        }
        /** What a screen reader says for each button. */
        private fun label(b: String) = when (b) {
            "power" -> tr("Turn on or off"); "mute" -> tr("Mute"); "up" -> tr("Up"); "down" -> tr("Down"); "left" -> tr("Left"); "right" -> tr("Right")
            "ok" -> "OK"; "back" -> tr("Back"); "playpause" -> tr("Play or pause"); "info" -> tr("Info"); "volup" -> tr("Volume up"); "voldown" -> tr("Volume down")
            "chup" -> tr("Channel up"); "chdown" -> tr("Channel down"); "red" -> tr("Red"); "green" -> tr("Green"); "yellow" -> tr("Yellow"); "blue" -> tr("Blue")
            "open" -> tr("Open TiviBro on the TV"); "a:home" -> tr("Home"); "a:menu" -> tr("Menu"); "a:guide" -> tr("Guide"); "rew" -> tr("Rewind"); "ff" -> tr("Fast forward")
            "pad" -> tr("Channel numbers"); "q0", "q1", "q2", "q3" -> tr("Quick")
            "hold" -> tr("Options (Hold OK)"); "tv" -> tr("Switch to another TV"); "star" -> tr("Favorite")
            else -> b.removePrefix("num")
        }

        /** Every Remote widget drawn again (the TV picked in the app changed). */
        fun drawAll(ctx: Context) {
            val wm = AppWidgetManager.getInstance(ctx)
            wm.getAppWidgetIds(ComponentName(ctx, RemoteWidget::class.java)).forEach { draw(ctx, wm, it) }
        }

        private fun draw(ctx: Context, wm: AppWidgetManager, id: Int) {
            I18n.ensure(ctx)
            // Its size now: the narrowest width and tallest height upright (the launcher reports both orientations).
            val o = wm.getAppWidgetOptions(id)
            val layout = layoutFor(o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT))
            val v = RemoteViews(ctx.packageName, layout)
            val tv = WidgetTvs.get(ctx, id)
            // Its TV's name; with several paired, a ▾ says tapping it switches to the next one.
            v.setTextViewText(R.id.rw_name, tv?.let { it.name + if (WidgetTvs.several(ctx)) "  ▾" else "" } ?: tr("Pair a TV in the app"))
            if (layout == R.layout.widget_remote_tall) {
                tall(ctx, v, tv?.id.orEmpty())
                if (tv != null && stale(ctx, tv.id)) TvReach.scope.launch { refresh(ctx, tv) }
            }
            /* An Android TV box: laid out like its own remote, which has a star button and no colour buttons.  Info's
               place gets the star (Favorite); the menu button is there already. */
            val box = tv?.box == true
            val buttons = if (box) BUTTONS.map { if (it.first == R.id.rw_info) R.id.rw_info to "star" else it } else BUTTONS
            v.setImageViewResource(R.id.rw_info, if (box) R.drawable.ic_star else R.drawable.ic_info)
            listOf(R.id.rw_red, R.id.rw_green, R.id.rw_yellow, R.id.rw_blue).forEach { v.setViewVisibility(it, if (box) android.view.View.GONE else android.view.View.VISIBLE) }
            // Each button's press carries this widget's id, so it goes to this widget's TV.
            buttons.forEachIndexed { n, (view, b) ->
                v.setOnClickPendingIntent(view, PendingIntent.getBroadcast(ctx, 100_000 + id * 64 + n, Intent(ctx, WidgetTaps::class.java).setAction(PRESS).putExtra("b", b)
                    .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
                v.setContentDescription(view, label(b))
            }
            wm.updateAppWidget(id, v)
        }

        /* The tall widget's middle: what's on and the quick buttons as last heard, or the number pad when 123 is on. */
        private fun tall(ctx: Context, v: RemoteViews, tvId: String) {
            val pad = padShown(ctx)
            v.setViewVisibility(R.id.rw_live, if (pad) android.view.View.GONE else android.view.View.VISIBLE)
            v.setViewVisibility(R.id.rw_nums, if (pad) android.view.View.VISIBLE else android.view.View.GONE)
            v.setTextViewText(R.id.rw_pad, if (pad) tr("Back") else "123")
            val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val now = runCatching { JSONObject(p.getString("now:$tvId", "{}")!!) }.getOrDefault(JSONObject())
            v.setTextViewText(R.id.rw_now_ch, now.optString("ch"))
            v.setTextViewText(R.id.rw_now_t, now.optString("t").ifBlank { tr("Nothing playing") })
            v.setProgressBar(R.id.rw_now_bar, 1000, now.optInt("p"), false)
            v.setViewVisibility(R.id.rw_now_bar, if (now.optInt("p") > 0) android.view.View.VISIBLE else android.view.View.INVISIBLE)
            val qs = cachedQuick(ctx, tvId)
            v.setViewVisibility(R.id.rw_quick, if (qs.isEmpty()) android.view.View.GONE else android.view.View.VISIBLE)
            QUICK_VIEWS.forEachIndexed { n, (box, l, vv) ->
                val q = qs.getOrNull(n)
                v.setViewVisibility(box, if (q == null) android.view.View.INVISIBLE else android.view.View.VISIBLE)
                if (q == null) return@forEachIndexed
                v.setTextViewText(l, q.label); v.setTextViewText(vv, q.v)
                v.setInt(box, "setBackgroundResource", if (q.on) R.drawable.remote_key_lit else R.drawable.remote_key)
                v.setTextColor(vv, if (q.on) 0xFF9FB6FF.toInt() else 0xFF8F9BBF.toInt())
                v.setContentDescription(box, q.label + ", " + q.v)
            }
        }
        private fun padShown(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean("pad", false)
        // Last heard more than 20 seconds ago (or never): ask again when the widget is drawn.
        private fun stale(ctx: Context, tvId: String) = System.currentTimeMillis() - ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getLong("at:$tvId", 0) > 20_000
        private fun hasTall(ctx: Context): Boolean {
            val wm = AppWidgetManager.getInstance(ctx)
            return wm.getAppWidgetIds(ComponentName(ctx, RemoteWidget::class.java)).any { id ->
                val o = wm.getAppWidgetOptions(id)
                layoutFor(o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT)) == R.layout.widget_remote_tall
            }
        }
        // The four quick buttons last heard, in the order the app's Remote shows them (Edit there picks them).
        private fun cachedQuick(ctx: Context, tvId: String): List<QuickItem> {
            val a = runCatching { org.json.JSONArray(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("quick:$tvId", "[]")) }.getOrNull() ?: return emptyList()
            return (0 until a.length()).map { a.getJSONObject(it).let { j -> QuickItem(j.optString("id"), j.optString("label"), j.optString("v"), j.optBoolean("on")) } }
        }

        /* What's on and the quick buttons from the TV (never opening TiviBro for it), kept, and the widgets drawn again.
           TiviBro not open, or the TV away: the widget says nothing is playing and hides the quick buttons. */
        internal suspend fun refresh(ctx: Context, tv: app.tivibro.phone.proto.Tv) {
            val c = TvClient(tv, 4000)
            val st = runCatching { withContext(Dispatchers.IO) { c.state(0, false) } }.getOrNull()
            val now = JSONObject()
            if (st != null && st.open) {
                if (st.vodTitle.isNotBlank()) now.put("ch", tr("Playing")).put("t", st.vodTitle).put("p", if (st.vodDur > 0) (1000L * st.vodPos / st.vodDur).toInt() else 0)
                else if (st.channel.isNotBlank()) {
                    val pr = st.now; val t = System.currentTimeMillis()
                    now.put("ch", listOf(st.number, st.channel).filter { it.isNotBlank() }.joinToString("  ")).put("t", pr?.title ?: st.channel)
                    if (pr != null && pr.end > pr.start) now.put("p", (1000L * (t - pr.start) / (pr.end - pr.start)).coerceIn(0, 1000).toInt())
                }
            }
            // TvClient.ask answers { ok, data } (or { pending }): the quick buttons are in data.
            val q = if (st?.open == true) runCatching { withContext(Dispatchers.IO) { c.ask("quick", JSONObject(), noOpen = true).optJSONObject("data")?.let { QuickNow.from(it) } } }.getOrNull() else null
            val chosen = QuickPrefs.load(ctx, tv.id)
            val have = q?.takeIf { !it.none }?.items?.associateBy { it.id } ?: emptyMap()
            val four = org.json.JSONArray()
            chosen.mapNotNull { have[it] }.take(4).forEach { four.put(JSONObject().put("id", it.id).put("label", it.label).put("v", it.v).put("on", it.on)) }
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("now:${tv.id}", now.toString()).putString("quick:${tv.id}", four.toString()).putLong("at:${tv.id}", System.currentTimeMillis()).apply()
            withContext(Dispatchers.Main) { drawAll(ctx) }
        }
    }
}
