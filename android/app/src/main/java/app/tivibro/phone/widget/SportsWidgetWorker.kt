/* Fills the Sports widget: the followed teams' games from ESPN (Scores), their logos kept on the phone, then every
   Sports widget drawn again.  A full read about every 15 minutes while a widget is on the home screen; while one of
   the games is live, its score and clock every minute from ESPN's small per-game feeds.  That minute is an alarm
   (LiveTick), not WorkManager: Android holds back an app's background jobs for hours when it isn't opened often,
   and the scores stood still until the refresh button.  When the phone doesn't know the TV's teams yet, the TV is asked (only if TiviBro is open
   on it: it is never opened for this). */
package app.tivibro.phone.widget

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import app.tivibro.phone.data.TvStore
import app.tivibro.phone.proto.SportsList
import app.tivibro.phone.proto.TvClient
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

class SportsWidgetWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result {
        refresh(applicationContext, inputData.getBoolean("full", false))
        return Result.success()
    }

    companion object {
        private const val EVERY = "tivibro-sports-widget"
        private const val SOON = "tivibro-sports-widget-soon"
        private val net = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

        /* One refresh, from the worker or the live alarm (it blocks: run it off the main thread).  [asked]: a full read
           was asked for (the refresh button, new teams).  Then the next one: in a minute while a game is live. */
        fun refresh(app: Context, asked: Boolean) {
            if (ids(app).isEmpty()) return
            if (MyTeams.all(app).isEmpty()) learnFromTv(app)
            val teams = MyTeams.all(app)
            val now = System.currentTimeMillis()
            val before = Cache.games(app)
            // Between full reads (every 15 minutes, or when asked), live games are brought up to date from ESPN's small
            // per-game feeds (Scores.refreshLive).  A full read when a game should have started, or one just ended.
            val full = asked || now - Cache.fullAt(app) > 14 * 60_000L || before.none { it.live } ||
                before.any { it.state == "pre" && it.start <= now }
            val games = when {
                teams.isEmpty() -> emptyList()
                full -> Scores.fetch(teams).take(12)
                else -> Scores.order(before.map { g -> if (g.live) Scores.refreshLive(g) ?: g else g })
            }
            games.flatMap { listOf(it.away.logo, it.home.logo) }.distinct().forEach { logo(app, it) }
            Cache.save(app, games, full)
            // An open inner card: its summary again every two minutes while the game is live (it's about 400 KB).
            DetailOpen.all(app).forEach { id -> games.firstOrNull { it.id == id }?.let { g ->
                val d = GameDetail.cached(app, id)
                if (d == null || asked || (g.live && now - d.at > 110_000L)) GameDetail.fetch(app, g)
            } }
            SportsWidget.drawAll(app)
            // Live: again in a minute, by alarm (LiveTick); a game that just ended gets a full read then too.  A game
            // about to start: around its start.  Nothing live or close: the 15-minute work is enough.
            when {
                games.any { it.live } -> LiveTick.at(app, 60_000L, full = before.any { b -> b.live && games.none { it.id == b.id && it.live } })
                games.any { it.state == "pre" && it.start - now in 0..15 * 60_000L } -> LiveTick.at(app, 5 * 60_000L, full = true)
                else -> LiveTick.cancel(app)
            }
        }

        // The TV's followed teams, from its Sports, when TiviBro is open on it (never opened for this).
        private fun learnFromTv(app: Context) {
            val tv = ids(app).firstOrNull()?.let { WidgetTvs.get(app, it) } ?: TvStore(app).tileChoice() ?: return      // the first widget's TV
            runCatching {
                val r = TvClient(tv, 20_000).ask("sports", JSONObject().put("op", "list"), noOpen = true)
                r.optJSONObject("data")?.let { MyTeams.learn(app, SportsList.from(it)) }
            }
        }

        fun ids(ctx: Context): IntArray = AppWidgetManager.getInstance(ctx).getAppWidgetIds(ComponentName(ctx, SportsWidget::class.java))

        /** A widget was added: refresh at once and every 15 minutes from now on. */
        fun start(ctx: Context) {
            WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(EVERY, ExistingPeriodicWorkPolicy.KEEP,
                PeriodicWorkRequestBuilder<SportsWidgetWorker>(15, TimeUnit.MINUTES).setConstraints(net).build())
            now(ctx)
        }
        /** The last widget went: nothing more to refresh. */
        fun stop(ctx: Context) { WorkManager.getInstance(ctx).cancelUniqueWork(EVERY); WorkManager.getInstance(ctx).cancelUniqueWork(SOON); LiveTick.cancel(ctx) }
        /** Refresh now, everything (the refresh button, new teams). */
        fun now(ctx: Context) = soon(ctx, 0, full = true)
        /** The app came on screen: the widget's games again (Android runs an open app's work at once). */
        fun opened(ctx: Context) { if (ids(ctx).isNotEmpty() && System.currentTimeMillis() - Cache.at(ctx) > 60_000L) soon(ctx, 0) }
        private fun soon(ctx: Context, minutes: Long, full: Boolean = false) {
            if (ids(ctx).isEmpty()) return
            WorkManager.getInstance(ctx).enqueueUniqueWork(SOON, ExistingWorkPolicy.REPLACE,
                OneTimeWorkRequestBuilder<SportsWidgetWorker>().setInitialDelay(minutes, TimeUnit.MINUTES).setConstraints(net)
                    .setInputData(androidx.work.workDataOf("full" to full)).build())
        }

        /** Where the logos are kept (LogoProvider serves them to the launcher). */
        const val LOGO_DIR = "widget-logos-160"
        // Team logos, kept small on the phone (RemoteViews carry bitmaps, and a list of them must stay light).
        internal fun file(ctx: Context, url: String): File {
            val name = MessageDigest.getInstance("SHA-1").digest(url.toByteArray()).joinToString("") { "%02x".format(it) }
            return File(File(ctx.filesDir, LOGO_DIR).apply { mkdirs() }, "$name.png")
        }
        private fun logo(ctx: Context, url: String) {
            if (!url.startsWith("https://")) return
            val f = file(ctx, url)
            if (f.exists()) return
            runCatching {
                val bytes = URL(url).openStream().use { it.readBytes() }
                val b = decodeNear(bytes, 160) ?: return
                val s = Bitmap.createScaledBitmap(b, 160, 160, true)      // sharp at the Spotlight's 56dp
                f.outputStream().use { s.compress(Bitmap.CompressFormat.PNG, 100, it) }
                if (s !== b) b.recycle()
            }
        }
        /* A logo decoded at about the size it's kept at, not its full size: ESPN's are 500 px or more, and a full
           decode took several times the memory the 160 px copy needs (Play's bitmap memory note).  The largest power
           of two that keeps both sides at [px] or more. */
        internal fun decodeNear(bytes: ByteArray, px: Int): Bitmap? {
            val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, o)
            if (o.outWidth <= 0 || o.outHeight <= 0) return null
            var n = 1
            while (o.outWidth / (n * 2) >= px && o.outHeight / (n * 2) >= px) n *= 2
            return BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = n })
        }
        /** A logo kept by [logo], or null. */
        fun logoBitmap(ctx: Context, url: String): Bitmap? = file(ctx, url).takeIf { it.exists() }?.let { BitmapFactory.decodeFile(it.path) }
    }
}

/** The games the widget last read, when, and when ESPN's scoreboards were last read in full. */
object Cache {
    private fun prefs(ctx: Context) = ctx.applicationContext.getSharedPreferences("sports-widget", Context.MODE_PRIVATE)
    fun save(ctx: Context, l: List<WGame>, full: Boolean = true) {
        val e = prefs(ctx).edit().putString("games", JSONArray().apply { l.forEach { put(it.json()) } }.toString()).putLong("at", System.currentTimeMillis())
        if (full) e.putLong("full", System.currentTimeMillis())
        e.apply()
    }
    fun fullAt(ctx: Context): Long = prefs(ctx).getLong("full", 0)
    fun games(ctx: Context): List<WGame> = runCatching { val a = JSONArray(prefs(ctx).getString("games", "[]")); (0 until a.length()).map { WGame.from(a.getJSONObject(it)) } }.getOrDefault(emptyList())
    fun at(ctx: Context): Long = prefs(ctx).getLong("at", 0)
}
