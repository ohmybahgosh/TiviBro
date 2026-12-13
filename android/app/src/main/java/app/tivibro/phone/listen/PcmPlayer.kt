/* Plays raw PCM from the TV (16-bit, 48 kHz, stereo) as it arrives, with as little delay as the phone allows.

   The TV sends at its own clock and the phone plays at its own, and the two never quite agree, so unplayed sound
   would slowly pile up in the network buffer (the sound drifting later and later behind the picture).  About every
   half second the player looks at how much is waiting and, past a fifth of a second, skips the excess: a tiny
   jump that's rarely heard, rather than a lag that grows.  Wi-Fi hiccups are handled the same way: the burst that
   follows a stall is skipped down to the normal cushion. */
package app.tivibro.phone.listen

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import java.io.InputStream
import java.net.Socket

class PcmPlayer(
    private val sock: Socket,
    /** LG's Sound Share sends big-endian samples; Android plays little-endian. */
    private val bigEndian: Boolean,
    /** Sound kept waiting after a skip, in ms: a box's player hands sound over in bursts and needs more than a TV. */
    cushionMs: Int = 50,
    /** Called once when the sound ends: null when [stop] was asked, the error otherwise (the TV stopped sending). */
    private val onEnd: (Exception?) -> Unit,
) {
    companion object {
        private const val RATE = 48_000
        private const val FRAME = 4                         // bytes per stereo 16-bit sample pair
        private const val CHUNK = 4096
    }

    // The cushion kept after a skip, and how much may wait before skipping down to it (four times the cushion).
    private val KEEP = RATE * FRAME / 1000 * cushionMs
    private val MAX_WAITING = KEEP * 4

    @Volatile private var stopped = false
    @Volatile var muted = false
        set(v) { field = v; track?.setVolume(if (v) 0f else 1f) }
    private var track: AudioTrack? = null
    private var thread: Thread? = null

    /** How many times sound was skipped to stay current (for the log). */
    @Volatile var skips = 0; private set

    fun start() {
        thread = Thread({ run() }, "listen-pcm").apply { priority = Thread.MAX_PRIORITY; start() }
    }

    // Reads the socket and plays it until stopped or the TV stops sending.
    private fun run() {
        var err: Exception? = null
        try {
            val t = newTrack()
            track = t
            t.setVolume(if (muted) 0f else 1f)
            t.play()
            val input = sock.getInputStream()
            catchUp(input)
            val buf = ByteArray(CHUNK)
            var have = 0
            var lastCheck = System.nanoTime()
            while (!stopped) {
                val n = input.read(buf, have, CHUNK - have)
                if (n < 0) throw java.io.EOFException("The TV stopped sending sound")
                have += n
                val whole = have - have % FRAME           // play whole sample pairs; keep the odd bytes for next time
                if (whole == 0) continue
                if (bigEndian) swap(buf, whole)
                t.write(buf, 0, whole)
                System.arraycopy(buf, whole, buf, 0, have - whole); have -= whole
                if (System.nanoTime() - lastCheck > 500_000_000L) { lastCheck = System.nanoTime(); catchUp(input) }
            }
        } catch (e: Exception) {
            if (!stopped) err = e
        } finally {
            runCatching { track?.stop() }; runCatching { track?.release() }; track = null
            runCatching { sock.close() }
            onEnd(err)
        }
    }

    // A small, low-latency AudioTrack for live sound (media volume, so the phone's volume keys work).
    private fun newTrack(): AudioTrack {
        val fmt = AudioFormat.Builder().setSampleRate(RATE).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_STEREO).build()
        val min = AudioTrack.getMinBufferSize(RATE, AudioFormat.CHANNEL_OUT_STEREO, AudioFormat.ENCODING_PCM_16BIT)
        return AudioTrack.Builder()
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MOVIE).build())
            .setAudioFormat(fmt)
            .setBufferSizeInBytes(maxOf(min * 2, RATE * FRAME / 10, KEEP * 2))
            .setTransferMode(AudioTrack.MODE_STREAM)
            .setPerformanceMode(AudioTrack.PERFORMANCE_MODE_LOW_LATENCY)
            .build()
    }

    // Skips what's waiting beyond the cushion (in whole sample pairs, so left and right stay in place).
    private fun catchUp(input: InputStream) {
        val waiting = input.available()
        if (waiting <= MAX_WAITING) return
        var drop = ((waiting - KEEP) / FRAME * FRAME).toLong()
        while (drop > 0) { val s = input.skip(drop); if (s <= 0) break; drop -= s }
        skips++
    }

    // Big-endian samples to the phone's little-endian, in place.
    private fun swap(b: ByteArray, n: Int) {
        var i = 0
        while (i < n) { val x = b[i]; b[i] = b[i + 1]; b[i + 1] = x; i += 2 }
    }

    /** Stops playing (the socket is closed, which also wakes the reading thread). */
    fun stop() {
        stopped = true
        runCatching { sock.close() }
    }
}
