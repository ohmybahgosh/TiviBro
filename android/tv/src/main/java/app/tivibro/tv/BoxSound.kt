package app.tivibro.tv

import android.media.audiofx.DynamicsProcessing
import android.os.Build
import android.util.Log
import org.json.JSONObject

/**
 * Dialogue boost, night mode and even volume on an Android box, with the box's own audio effects (DynamicsProcessing,
 * Android 9 and later) on the box player's sound, instead of webOS's way through the converter (service/convert.js
 * dialogue filters).  The settings come from the page as app/js/dialog.js fx() gives them: { b: '' | low | medium |
 * high, n: night mode, l: even out the volume }.
 *
 * Dialogue boost raises the band voices sit in (1 to 4 kHz) and lowers the deep rumble under them a little; night
 * mode and even volume squeeze loud sounds down toward quiet ones (a compressor), night mode more; a limiter keeps
 * the louder voices from clipping.
 */
class BoxSound private constructor(private val dp: DynamicsProcessing) {
    fun release() { try { dp.enabled = false; dp.release() } catch (e: Exception) {} }

    companion object {
        // Up to 7.1: every channel the box may decode gets the same shaping.
        private const val CHANNELS = 8
        // Voices' band raised by these dB for each boost level.
        private val BOOST = mapOf("low" to 3f, "medium" to 6f, "high" to 9f)

        /** Is any shaping asked for (otherwise the sound goes on untouched, passthrough included)? */
        fun wanted(fx: JSONObject): Boolean = BOOST.containsKey(fx.optString("b")) || fx.optBoolean("n") || fx.optBoolean("l")

        /** The effects on a sound session, or null on a box too old for them or one that refuses. */
        fun on(session: Int, fx: JSONObject): BoxSound? {
            if (Build.VERSION.SDK_INT < 28 || session == 0) return null
            return try {
                val boost = BOOST[fx.optString("b")] ?: 0f
                val squeeze = fx.optBoolean("n") || fx.optBoolean("l")
                val cfg = DynamicsProcessing.Config.Builder(DynamicsProcessing.VARIANT_FAVOR_FREQUENCY_RESOLUTION, CHANNELS,
                    true, 4, squeeze, 1, false, 0, true).build()
                // The bands, each up to its cutoff: rumble, low voice, voice, the rest.
                val cut = floatArrayOf(250f, 1000f, 4000f, 20000f)
                val gain = floatArrayOf(-boost / 3, boost / 2, boost, 0f)
                val eq = DynamicsProcessing.Eq(true, true, 4)
                for (i in 0 until 4) eq.setBand(i, DynamicsProcessing.EqBand(true, cut[i], gain[i]))
                cfg.setPreEqAllChannelsTo(eq)
                if (squeeze) {
                    // One band over everything: night mode squeezes harder and from lower down than even volume.
                    val night = fx.optBoolean("n")
                    val b = DynamicsProcessing.MbcBand(true, 20000f, 10f, 200f, if (night) 4f else 2.5f, if (night) -32f else -24f,
                        3f, -90f, 1f, 0f, if (night) 6f else 3f)
                    val mbc = DynamicsProcessing.Mbc(true, true, 1); mbc.setBand(0, b)
                    cfg.setMbcAllChannelsTo(mbc)
                }
                cfg.setLimiterAllChannelsTo(DynamicsProcessing.Limiter(true, true, 0, 1f, 60f, 10f, -2f, 0f))
                val dp = DynamicsProcessing(0, session, cfg)
                dp.enabled = true
                BoxSound(dp)
            } catch (e: Exception) { Log.w("TiviBroSound", "the box's audio effects could not start", e); null }
        }
    }
}
