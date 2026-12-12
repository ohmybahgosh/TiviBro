package app.tivibro.tv

import android.app.Activity
import android.content.Context

/**
 * What the TV face asks of the rest of the Android app (the phone app's module, which takes this library in and
 * provides [TvApp] as app.tivibro.phone.tv.PhoneTvApp): updating the app itself, Android's way.  Found by name, so
 * this library needs nothing from the app module and builds on its own.
 */
interface TvApp {
    /** Starts looking for a newer release (in the background).  [channel]: "alpha", "beta" or "release", which
     *  releases count (app/js/update.js channel); empty: the kind of build that's running. */
    fun checkUpdate(ctx: Context, channel: String)
    /** Where updating is, as JSON for app/js/update.js: { state, version, pre, size, progress, error }.
     *  state: idle, checking, current, available, installing, installed, error, or store (Google Play updates it). */
    fun updateState(ctx: Context): String
    /** Downloads and installs the release found, through Android's installer (it asks the viewer first). */
    fun installUpdate(activity: Activity)
}

/** The app's [TvApp], or null when the app has none (a build of this library alone). */
object TvHooks {
    val app: TvApp? by lazy {
        try { Class.forName("app.tivibro.phone.tv.PhoneTvApp").getDeclaredConstructor().newInstance() as TvApp } catch (e: Exception) { null }
    }
}
