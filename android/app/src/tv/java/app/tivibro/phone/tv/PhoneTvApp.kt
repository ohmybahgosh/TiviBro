package app.tivibro.phone.tv

import android.app.Activity
import android.content.Context
import app.tivibro.phone.BuildConfig
import app.tivibro.phone.proto.AppRelease
import app.tivibro.phone.proto.AppUpdate
import app.tivibro.phone.update.UpdateStep
import app.tivibro.phone.update.Updater
import app.tivibro.tv.TvApp
import org.json.JSONObject

/**
 * The TV face's updates (android/tv TvApp), with the phone app's own updater: the release APK from GitHub, checked
 * and handed to Android's installer (update/Updater.kt), or Google Play for the Play build.  Only in an APK built
 * with the TV face (app/build.gradle.kts adds src/tv then).
 */
class PhoneTvApp : TvApp {
    @Volatile private var checking = false
    @Volatile private var checked = false
    @Volatile private var found: AppRelease? = null
    @Volatile private var error = ""

    override fun checkUpdate(ctx: Context, channel: String) {
        if (checking || !BuildConfig.SELF_UPDATE) return
        /* A finished or failed install from before stays as the updater's last step, and updateState reads that first:
           after an update installed, every later Check for updates said "up to date" at once without looking.  A new
           check starts from nothing (reset leaves an install that is still running alone). */
        Updater.reset()
        checking = true; error = ""
        Thread({
            try { found = AppUpdate.check(BuildConfig.VERSION_NAME, channel.ifEmpty { AppUpdate.channelOf(BuildConfig.VERSION_NAME) }); checked = true; carryOn(ctx) }
            catch (e: Exception) { error = e.message ?: "The update check failed." }
            finally { checking = false }
        }, "tivibro-tv-update").start()
    }

    /* Android closed TiviBro when "Install unknown apps" was turned on for it (Updater.start had opened that page):
       the update the viewer asked for carries on by itself at the next start, within 15 minutes. */
    private fun carryOn(ctx: Context) {
        val r = found ?: return
        val prefs = ctx.getSharedPreferences(Updater.PREFS, Context.MODE_PRIVATE)
        val at = prefs.getLong("permAt", 0)
        if (at == 0L || System.currentTimeMillis() - at > 15 * 60000 || !Updater.allowed(ctx)) return
        prefs.edit().remove("permAt").putLong("permDone", at).apply()   // permDone: the page still reads when it was
        Updater.start(ctx.applicationContext, r)
    }

    /* The same states app/js/update.js uses on webOS, so Settings shows them the same way. */
    override fun updateState(ctx: Context): String {
        val o = JSONObject()
        val r = found
        if (r != null) o.put("version", r.version).put("pre", r.version.contains("-")).put("size", r.size)
        val step = Updater.step.value
        val state = when {
            !BuildConfig.SELF_UPDATE -> "store"
            step is UpdateStep.Downloading -> { if (step.total > 0) o.put("progress", step.done * 100 / step.total); "installing" }
            step is UpdateStep.Installing || step is UpdateStep.Confirm || step is UpdateStep.NeedsPermission -> "installing"
            /* Android closes TiviBro to replace it and sends the installer's "done" afterwards, to the new version
               (it started TiviBro for it): this version is the one installed, so it's up to date. */
            step is UpdateStep.Done -> "current"
            step is UpdateStep.Failed -> { o.put("error", step.message); "error" }
            checking -> "checking"
            error.isNotEmpty() -> { o.put("error", error); "error" }
            r != null -> "available"
            checked -> "current"
            else -> "idle"
        }
        return o.put("state", state).toString()
    }

    override fun installUpdate(activity: Activity) {
        val r = found ?: return
        activity.runOnUiThread { Updater.start(activity, r) }
    }
}
