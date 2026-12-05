/* The Sports widget: the games of the teams the TV follows (My teams), live ones first with their score, then the
   next ones and today's results.  Any size from a strip to the whole page (Android's widget resizing).  Tapping a
   game opens its inner card (more about it: GameDetail), with All my teams at its top to go back; Watch on TV plays it on the
   TV (turned on first when it can be), its channels tried in turn as the TV's launcher links do, or the channel
   picked in the inner card.  The title opens the app, the arrow refreshes.  Filled by SportsWidgetWorker; drawn from
   its cache. */
package app.tivibro.phone.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import android.widget.Toast
import app.tivibro.phone.I18n
import app.tivibro.phone.MainActivity
import app.tivibro.phone.R
import app.tivibro.phone.data.TvStore
import app.tivibro.phone.proto.TbException
import app.tivibro.phone.proto.TvClient
import app.tivibro.phone.tr
import app.tivibro.phone.work.TvReach
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class SportsWidget : AppWidgetProvider() {
    override fun onEnabled(ctx: Context) = SportsWidgetWorker.start(ctx)
    override fun onDisabled(ctx: Context) = SportsWidgetWorker.stop(ctx)
    override fun onDeleted(ctx: Context, ids: IntArray) = WidgetTvs.forget(ctx, ids)

    override fun onUpdate(ctx: Context, wm: AppWidgetManager, ids: IntArray) {
        ids.forEach { draw(ctx, wm, it) }
        SportsWidgetWorker.start(ctx)
    }

    /* A tap on the widget, from WidgetTaps (the buttons' own receiver, which other apps can't reach): refresh, open a
       game's card, back, a highlight, or Watch on TV. */
    internal fun tap(ctx: Context, i: Intent) {
        I18n.ensure(ctx)
        when (i.action) {
            REFRESH -> { Toast.makeText(ctx, tr("Getting the scores…"), Toast.LENGTH_SHORT).show(); SportsWidgetWorker.now(ctx) }
            PLAY -> {
                val widget = i.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, 0)
                val app = ctx.applicationContext
                when {
                    i.hasExtra("back") -> { DetailOpen.close(app, widget); drawAll(app) }
                    i.hasExtra("open") -> open(app, widget, i.getStringExtra("open").orEmpty())
                    i.hasExtra("url") -> link(app, i.getStringExtra("url").orEmpty())
                    // The TV's name in the title row: the next paired TV for this widget.
                    i.hasExtra("tv") -> { WidgetTvs.next(app, widget)?.let { Toast.makeText(app, tr("Games from this widget now play on {x}", "x" to it.name), Toast.LENGTH_SHORT).show() }; drawAll(app) }
                    else -> play(app, widget, i.getStringExtra("team").orEmpty(), i.getStringExtra("what").orEmpty(), i.getStringExtra("k").orEmpty())
                }
            }
        }
    }

    // A game tapped: its inner card at once (with what was read before, or "Getting the game's details"), then ESPN's
    // summary read and drawn.
    private fun open(app: Context, widget: Int, game: String) {
        if (game.isBlank()) return
        DetailOpen.open(app, widget, game)
        drawAll(app)
        val g = Cache.games(app).firstOrNull { it.id == game } ?: return
        TvReach.scope.launch { GameDetail.fetch(app, g); GameDetail.tidy(app); withContext(Dispatchers.Main) { drawAll(app) } }
    }

    // A highlight: ESPN's page for it, in the browser.
    private fun link(app: Context, url: String) {
        if (!url.startsWith("https://")) return
        runCatching { app.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
            .onFailure { Toast.makeText(app, tr("Couldn't open that"), Toast.LENGTH_SHORT).show() }
    }

    // A game tapped: played on this widget's TV (WidgetTvs), in TvReach's scope (a receiver is let go of within seconds).
    // [k]: a channel picked in the inner card, played as it is; otherwise the team's game, its channels tried in turn.
    private fun play(app: Context, widget: Int, team: String, what: String, k: String = "") {
        val tv = WidgetTvs.get(app, widget)
        if (tv == null) { Toast.makeText(app, tr("Pair a TV in the app"), Toast.LENGTH_LONG).show(); return }
        if (team.isBlank() && k.isBlank()) return
        Toast.makeText(app, tr("Putting {x} on {y}…", "x" to what, "y" to tv.name), Toast.LENGTH_SHORT).show()
        TvReach.scope.launch {
            val msg = if (!TvReach.up(app, tv)) tr("{x} didn't answer.  Is the phone on the same network?", "x" to tv.name)
            else try { if (k.isNotBlank()) TvClient(tv, 15_000).play(k) else TvClient(tv, 15_000).playTeam(team); tr("Playing {x} on {y}", "x" to what, "y" to tv.name) }
            catch (e: TbException) { if (e.code == "bad") tr("Update TiviBro on {x} to play games from the widget.", "x" to tv.name) else e.message ?: tr("{x} didn't answer.  Is the phone on the same network?", "x" to tv.name) }
            catch (e: Exception) { tr("{x} didn't answer.  Is the phone on the same network?", "x" to tv.name) }
            withContext(Dispatchers.Main) { Toast.makeText(app, msg, Toast.LENGTH_LONG).show() }
        }
    }

    companion object {
        const val REFRESH = "app.tivibro.phone.WIDGET_REFRESH"
        const val PLAY = "app.tivibro.phone.WIDGET_PLAY"

        /** Every Sports widget drawn again from the cache (after the worker read new scores). */
        fun drawAll(ctx: Context) {
            val wm = AppWidgetManager.getInstance(ctx)
            val ids = wm.getAppWidgetIds(ComponentName(ctx, SportsWidget::class.java))
            // One widget that fails to draw (logged) mustn't keep the others, or the list, from updating.
            ids.forEach { id -> runCatching { draw(ctx, wm, id) }.onFailure { android.util.Log.w("TiviBroWidget", "Sports widget $id: ${it.message}") } }
            // Android 12+ draws carry the whole list; older ones ask SportsWidgetService again.
            if (android.os.Build.VERSION.SDK_INT < 31) @Suppress("DEPRECATION") wm.notifyAppWidgetViewDataChanged(ids, R.id.sw_list)
        }

        internal fun draw(ctx: Context, wm: AppWidgetManager, id: Int) {
            I18n.ensure(ctx)
            val v = RemoteViews(ctx.packageName, R.layout.widget_sports)
            /* The title bar never changes with a game's card (the card is all in the list, starting with All my teams):
               on a Pixel the launcher sometimes skipped this bar's update while the list changed, and it got stuck. */
            v.setTextViewText(R.id.sw_title, tr("My teams"))
            val at = Cache.at(ctx)
            // When the scores were read, only once they are getting old (the phone offline, or Android holding the
            // refresh back): a time that sits there looked like part of the scores.
            val old = at > 0 && System.currentTimeMillis() - at > 20 * 60_000L
            v.setTextViewText(R.id.sw_when, if (old) tr("Updated {x}", "x" to android.text.format.DateFormat.getTimeFormat(ctx).format(java.util.Date(at))) else "")
            v.setTextViewText(R.id.sw_empty, when {
                MyTeams.all(ctx).isEmpty() -> tr("Follow teams in My teams on the TV, then open the app's Sports tab once.")
                at == 0L -> tr("Getting the scores…")
                else -> tr("No games this week")
            })
            // The list: Android 12+ gets every row whole (sportsRows, logos inside); older ones ask SportsWidgetService,
            // with its own URI per widget so each keeps its own list.
            if (android.os.Build.VERSION.SDK_INT >= 31) v.setRemoteAdapter(R.id.sw_list, sportsRows(ctx, id))
            else {
                val svc = Intent(ctx, SportsWidgetService::class.java).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
                svc.data = Uri.parse(svc.toUri(Intent.URI_INTENT_SCHEME))
                @Suppress("DEPRECATION") v.setRemoteAdapter(R.id.sw_list, svc)
            }
            v.setEmptyView(R.id.sw_list, R.id.sw_empty)
            // One per widget (its id in it), so a game opens in the widget it was tapped in.
            v.setPendingIntentTemplate(R.id.sw_list, PendingIntent.getBroadcast(ctx, 2000 + id, Intent(ctx, WidgetTaps::class.java).setAction(PLAY).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE))
            // Its TV, with several paired (tap: the next one).
            val tv = WidgetTvs.get(ctx, id)
            val several = tv != null && WidgetTvs.several(ctx)
            v.setViewVisibility(R.id.sw_tv, if (several) android.view.View.VISIBLE else android.view.View.GONE)
            if (several) {
                v.setTextViewText(R.id.sw_tv, tv!!.name + "  ▾")
                v.setContentDescription(R.id.sw_tv, tr("Games play on {x}.  Tap to switch to another TV.", "x" to tv.name))
                v.setOnClickPendingIntent(R.id.sw_tv, PendingIntent.getBroadcast(ctx, 3000 + id, Intent(ctx, WidgetTaps::class.java).setAction(PLAY)
                    .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id).putExtra("tv", true), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
            }
            v.setOnClickPendingIntent(R.id.sw_title, PendingIntent.getActivity(ctx, 2, Intent(ctx, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE))
            v.setOnClickPendingIntent(R.id.sw_refresh, PendingIntent.getBroadcast(ctx, 3, Intent(ctx, WidgetTaps::class.java).setAction(REFRESH), PendingIntent.FLAG_IMMUTABLE))
            wm.updateAppWidget(id, v)
        }
    }
}
