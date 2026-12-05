package app.tivibro.tv

import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.graphics.drawable.toBitmap
import androidx.tvprovider.media.tv.PreviewChannel
import androidx.tvprovider.media.tv.PreviewChannelHelper
import androidx.tvprovider.media.tv.PreviewProgram
import androidx.tvprovider.media.tv.TvContractCompat
import androidx.tvprovider.media.tv.WatchNextProgram
import org.json.JSONObject
import java.util.concurrent.Executors

/**
 * TiviBro on the box's own home screen (app/js/boxapp.js sends what to show, Bridge.setHomeRows):
 *  - Continue watching (Android's Watch Next): the provider's movies and episodes part-way, each opening TiviBro on
 *    it again (tivibro://resume/<key>, launch.js).  Android TV and Google TV show these.
 *  - A "TiviBro Favorites" row of the viewer's Favorites, each playing its channel (tivibro://channel?key=...).  Only
 *    Android TV's home screen shows an app's own rows; Google TV keeps them to itself.
 * Each update takes away what TiviBro put there before and puts the new list in (a few dozen rows at most).  A title
 * the viewer took off Continue watching on the home screen stays off until it is watched again.  Fire TV's home
 * screen shows neither, so it isn't offered there ([can]).
 */
object HomeRows {
    private val work = Executors.newSingleThreadExecutor()
    private const val PREFS = "homeRows"

    /** The box has home screen rows: Android 8 or newer with the TV provider, and not a Fire TV. */
    fun can(c: Context): Boolean {
        if (Build.VERSION.SDK_INT < 26) return false
        val pm = c.packageManager
        if (pm.hasSystemFeature("amazon.hardware.fire_tv") || !pm.hasSystemFeature(PackageManager.FEATURE_LEANBACK)) return false
        return pm.resolveContentProvider(TvContractCompat.AUTHORITY, 0) != null
    }

    /** What the rows show now (boxapp.js sendHome): { watchNext: [...], favs: [...], favsName }.  Done in the background. */
    fun set(c: Context, json: String) {
        val app = c.applicationContext
        work.execute {
            try {
                val j = JSONObject(json)
                val n = watchNext(app, j)
                val f = favorites(app, j)
                android.util.Log.i("TiviBro", "Home screen rows: $n in Continue watching, $f Favorites")
            } catch (e: Exception) {
                android.util.Log.w("TiviBro", "Home screen rows: " + e.message)
            }
        }
    }

    /* Continue watching: TiviBro's rows there replaced by the list.  One the viewer took away (no longer browsable)
       is remembered with when it was last watched, and stays away until it's watched again after that. */
    private fun watchNext(c: Context, j: JSONObject): Int {
        val prefs = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val removed = HashMap<String, Long>()
        prefs.getString("removed", "{}")?.let { r -> JSONObject(r).let { o -> o.keys().forEach { k -> removed[k] = o.optLong(k) } } }
        val cr = c.contentResolver
        cr.query(TvContractCompat.WatchNextPrograms.CONTENT_URI, null, null, null, null)?.use { cur ->
            while (cur.moveToNext()) {
                val p = WatchNextProgram.fromCursor(cur)
                val key = p.internalProviderId ?: ""
                if (!p.isBrowsable && key.isNotEmpty()) removed[key] = p.lastEngagementTimeUtcMillis
                cr.delete(TvContractCompat.buildWatchNextProgramUri(p.id), null, null)
            }
        }
        val list = j.optJSONArray("watchNext")
        val helper = PreviewChannelHelper(c)
        val still = HashMap<String, Long>()
        var n = 0
        for (i in 0 until (list?.length() ?: 0)) {
            val x = list!!.getJSONObject(i)
            val key = x.optString("k")
            val at = x.optLong("at")
            val gone = removed[key]
            if (gone != null && at <= gone + 60_000L) { still[key] = gone; continue }
            val episode = x.optString("kind") == "series"
            val b = WatchNextProgram.Builder()
                .setWatchNextType(TvContractCompat.WatchNextPrograms.WATCH_NEXT_TYPE_CONTINUE)
                .setType(if (episode) TvContractCompat.PreviewProgramColumns.TYPE_TV_EPISODE else TvContractCompat.PreviewProgramColumns.TYPE_MOVIE)
                .setLastEngagementTimeUtcMillis(at)
                .setLastPlaybackPositionMillis(x.optLong("pos").toInt())
                .setDurationMillis(x.optLong("dur").toInt())
                .setInternalProviderId(key)
                .setIntentUri(Uri.parse("tivibro://resume/" + Uri.encode(key)))
            b.setTitle(x.optString("t"))
            if (episode && x.optString("sub").isNotEmpty()) b.setEpisodeTitle(x.optString("sub"))
            x.optString("img").takeIf { it.isNotEmpty() }?.let { b.setPosterArtUri(Uri.parse(it)).setPosterArtAspectRatio(TvContractCompat.PreviewProgramColumns.ASPECT_RATIO_2_3) }
            helper.publishWatchNextProgram(b.build())
            n++
        }
        prefs.edit().putString("removed", JSONObject(still as Map<*, *>).toString()).apply()
        return n
    }

    /* The Favorites row: made once (Android asks nothing for an app's first row), its programmes replaced by the list;
       an empty list takes the row away. */
    private fun favorites(c: Context, j: JSONObject): Int {
        val prefs = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val helper = PreviewChannelHelper(c)
        val favs = j.optJSONArray("favs")
        var id = prefs.getLong("channel", -1L)
        if (id >= 0 && helper.getPreviewChannel(id) == null) id = -1L
        prefs.getString("programs", "")?.split(",")?.mapNotNull { it.toLongOrNull() }?.forEach { helper.deletePreviewProgram(it) }
        if (favs == null || favs.length() == 0) {
            if (id >= 0) helper.deletePreviewChannel(id)
            prefs.edit().remove("channel").remove("programs").apply()
            return 0
        }
        if (id < 0) {
            val logo = c.packageManager.getApplicationIcon(c.applicationInfo).toBitmap(256, 256)
            val ch = PreviewChannel.Builder().setDisplayName(j.optString("favsName", "TiviBro Favorites"))
                .setAppLinkIntentUri(Uri.parse("tivibro://view/live")).setLogo(logo).setInternalProviderId("favorites").build()
            id = helper.publishDefaultChannel(ch)
        }
        val ids = ArrayList<Long>()
        for (i in 0 until favs.length()) {
            val x = favs.getJSONObject(i)
            val b = PreviewProgram.Builder().setChannelId(id)
                .setType(TvContractCompat.PreviewProgramColumns.TYPE_CHANNEL)
                .setWeight(favs.length() - i)
                .setInternalProviderId(x.optString("k"))
                .setIntentUri(Uri.parse("tivibro://channel?key=" + Uri.encode(x.optString("k"))))
            b.setTitle(x.optString("t"))
            if (x.optString("sub").isNotEmpty()) b.setDescription(x.optString("sub"))
            x.optString("img").takeIf { it.isNotEmpty() }?.let { b.setPosterArtUri(Uri.parse(it)).setPosterArtAspectRatio(TvContractCompat.PreviewProgramColumns.ASPECT_RATIO_16_9) }
            ids.add(helper.publishPreviewProgram(b.build()))
        }
        prefs.edit().putLong("channel", id).putString("programs", ids.joinToString(",")).apply()
        return ids.size
    }
}
