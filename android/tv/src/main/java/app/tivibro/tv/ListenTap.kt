package app.tivibro.tv

import android.util.Log
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.audio.TeeAudioProcessor
import org.json.JSONObject
import java.io.OutputStream
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.security.SecureRandom
import java.util.concurrent.ArrayBlockingQueue

/**
 * Listen on the phone from a box (the phone app's Listen, as LG's Sound Share does it on a TV): the sound the box's
 * own player decodes is copied here ([tee], after the stereo mix) and sent to one phone over TCP as raw PCM, 16-bit
 * little-endian, 48 kHz stereo, the box's own output going quiet meanwhile (BoxPlayer.applyVolume).
 *
 * The phone asks TiviBro (the "listen" ask, phone.js) and gets back the port and a one-time token; it connects and
 * sends the token and a newline first.  One phone at a time: a new one takes over.  When the phone goes away the box's
 * sound comes back by itself, so a dropped phone never leaves the box silent.
 *
 * Only what the box's player plays is heard (live TV, movies, Plex and the rest with Settings > Playback > The box's
 * player on, the default); the WebView's own videos aren't.  The sound is copied on the audio thread, so that side
 * only converts and queues: a writer thread sends, and drops sound when the phone falls behind.
 */
@OptIn(UnstableApi::class)
object ListenTap {
    private const val TAG = "TiviBroListen"
    private const val PORT = 47830
    private const val OUT_RATE = 48_000
    /** Several seconds of chunks waiting at most (the box's own sound buffer, held while paused); past that sound is dropped. */
    private const val QUEUE = 400
    /** How far ahead of the box's own clock sound is sent: about what the network, the phone's cushion and its
        speaker take, so the phone plays it as the picture shows it. */
    private const val LEAD_US = 300_000L
    /** 40 ms of silence (16-bit stereo at 48 kHz), sent while nothing plays. */
    private val SILENCE = ByteArray(OUT_RATE / 25 * 4)

    /** Listening: a phone asked and hasn't gone.  BoxPlayer mutes its own output while this is on. */
    @Volatile var on = false
        private set
    /** Called on the main thread when [on] changes (BoxPlayer puts its volume right, and decodes surround here). */
    var changed: () -> Unit = {}

    private val main = android.os.Handler(android.os.Looper.getMainLooper())
    private var server: ServerSocket? = null
    @Volatile private var client: Socket? = null
    private var token = ""
    /* Each chunk with the media time it starts at (the sink's input time, BoxPlayer).  The writer sends a chunk only
       when the box's clock is near it, so the phone stays in step after a pause, a stall or a seek: the copy is taken
       before the box's own sound buffer, which runs ahead of what the box plays by a varying amount (paused, it
       holds up to a second the phone had already played). */
    private class Chunk(val b: ByteArray, val us: Long)
    private val queue = ArrayBlockingQueue<Chunk>(QUEUE)
    private var writer: Thread? = null

    // The format coming in (from the player's last flush) and the resampler's place between two input frames.
    @Volatile private var inRate = OUT_RATE
    @Volatile private var inCh = 2
    @Volatile private var inEnc = C.ENCODING_PCM_16BIT
    private var frac = 0.0
    private var lastL = 0
    private var lastR = 0

    /** The media time of the sound going into the box's sink now (BoxPlayer's sink wrapper, before the tee runs). */
    @Volatile var inUs = 0L
    /** Where the box's own sound is playing now (the sink's clock), or MIN_VALUE when not known yet. */
    @Volatile var playedUs = Long.MIN_VALUE

    /** The audio processor BoxPlayer puts last in its chain: every buffer of decoded sound passes through here. */
    fun tee(): TeeAudioProcessor = TeeAudioProcessor(object : TeeAudioProcessor.AudioBufferSink {
        override fun flush(sampleRateHz: Int, channelCount: Int, encoding: Int) {
            inRate = sampleRateHz; inCh = channelCount; inEnc = encoding; frac = 0.0
            // A new video or a seek: sound kept for the old place is no use, and the clock starts again.
            queue.clear(); playedUs = Long.MIN_VALUE
        }
        override fun handleBuffer(buffer: ByteBuffer) { if (client != null) push(buffer) }
    })

    /**
     * Starts listening (or again, for a new phone): the server waits for the phone with a fresh token.  Returns
     * { port, token } for the phone.  The box's sound stays on until the phone has connected.
     */
    @Synchronized fun start(): JSONObject {
        val buf = ByteArray(16); SecureRandom().nextBytes(buf)
        token = buf.joinToString("") { "%02x".format(it) }
        if (server == null) {
            val s = ServerSocket()
            s.reuseAddress = true
            /* The fixed port first, so a firewall rule or a log line means one thing; any free one when another app
               holds it. */
            try { s.bind(InetSocketAddress(PORT)) } catch (e: Exception) { s.bind(InetSocketAddress(0)) }
            server = s
            Thread({ accept(s) }, "listen-accept").apply { isDaemon = true; start() }
        }
        Log.i(TAG, "waiting for a phone on port ${server?.localPort}")
        return JSONObject().put("port", server?.localPort ?: 0).put("token", token).put("rate", OUT_RATE).put("ch", 2).put("enc", "s16le")
    }

    /** Stops listening: the phone is let go and the box's sound comes back. */
    @Synchronized fun stop() {
        token = ""
        runCatching { client?.close() }; client = null
        runCatching { server?.close() }; server = null
        queue.clear()
        setOn(false)
    }

    // Takes phones as they come: one whose first line is the token becomes the listener (any earlier one is let go).
    private fun accept(s: ServerSocket) {
        while (!s.isClosed) {
            val c = try { s.accept() } catch (e: Exception) { break }
            try {
                c.soTimeout = 5000
                val line = StringBuilder()
                val inp = c.getInputStream()
                while (line.length < 80) { val b = inp.read(); if (b < 0 || b == '\n'.code) break; line.append(b.toChar()) }
                val want = synchronized(this) { token }
                if (want.isEmpty() || line.toString().trim() != want) { c.close(); continue }
                c.tcpNoDelay = true
                c.sendBufferSize = 64 * 1024
                c.soTimeout = 0
                synchronized(this) { runCatching { client?.close() }; client = c; queue.clear() }
                Log.i(TAG, "a phone is listening (${c.inetAddress.hostAddress})")
                setOn(true)
                startWriter(c)
            } catch (e: Exception) { runCatching { c.close() } }
        }
    }

    // Sends what the audio thread queued to this phone, until it goes; then the box's sound comes back.
    private fun startWriter(c: Socket) {
        writer = Thread({
            var out: OutputStream? = null
            try {
                out = c.getOutputStream()
                // Watches the phone's side too: it sends nothing more, so a read that ends means the phone has gone.
                Thread({ runCatching { while (c.getInputStream().read() >= 0) { } }; runCatching { c.close() } }, "listen-watch").apply { isDaemon = true; start() }
                /* While nothing plays (a channel changing, a video loading or paused) silence goes out instead, so the
                   phone keeps playing and never takes the quiet for the box having gone.  Only after a whole second
                   without sound: the player hands sound over in bursts, and silence slipped in between them made it
                   choppy. */
                var heard = System.nanoTime()
                while (!c.isClosed) {
                    val h = queue.peek(); val played = playedUs
                    // Due: the box's clock is within LEAD of it (or not known yet, at a start).
                    if (h != null && (played == Long.MIN_VALUE || h.us <= played + LEAD_US)) { queue.poll(); out.write(h.b); heard = System.nanoTime(); continue }
                    if (System.nanoTime() - heard > 1_000_000_000L) { out.write(SILENCE); Thread.sleep(40) } else Thread.sleep(5)
                }
            } catch (e: Exception) {
                Log.i(TAG, "the phone stopped listening: ${e.message}")
            } finally {
                runCatching { c.close() }
                val last = synchronized(this) { if (client === c) { client = null; true } else false }
                Log.i(TAG, "the phone's connection ended" + if (last) "; the box's sound is back" else "")
                if (last) setOn(false)
            }
        }, "listen-send").apply { isDaemon = true; start() }
    }

    private fun setOn(v: Boolean) {
        if (on == v) return
        on = v
        main.post { runCatching { changed() } }
    }

    /*
     * One buffer of decoded sound to 16-bit little-endian stereo at 48 kHz, queued for the phone.  16-bit or float
     * samples; mono doubled, more than two channels as their first two (the player mixes surround to stereo before
     * this unless stereo is off); other rates stretched to 48 kHz by straight lines between samples (fine for
     * listening on a phone).  Full queue: the oldest goes, so the phone stays current.
     */
    private fun push(src: ByteBuffer) {
        val b = src.duplicate().order(ByteOrder.nativeOrder())
        val ch = inCh.coerceAtLeast(1)
        val float = inEnc == C.ENCODING_PCM_FLOAT
        if (!float && inEnc != C.ENCODING_PCM_16BIT) return          // anything else (24-bit, passthrough): not sent
        val bytesPer = if (float) 4 else 2
        val frames = b.remaining() / (bytesPer * ch)
        if (frames <= 0) return
        val step = inRate.toDouble() / OUT_RATE
        val out = ByteBuffer.allocate(((frames / step) + 2).toInt() * 4).order(ByteOrder.LITTLE_ENDIAN)
        val base = b.position()
        fun sample(f: Int, c: Int): Int {
            val at = base + (f * ch + c) * bytesPer
            return if (float) (b.getFloat(at).coerceIn(-1f, 1f) * 32767f).toInt() else b.getShort(at).toInt()
        }
        var prevL = lastL; var prevR = lastR
        var i = 0
        while (i < frames) {
            val l = sample(i, 0); val r = if (ch > 1) sample(i, 1) else l
            // Each output sample between the previous input frame and this one (frac: how far along, 0 to 1).
            while (frac < 1.0) {
                out.putShort((prevL + (l - prevL) * frac).toInt().toShort())
                out.putShort((prevR + (r - prevR) * frac).toInt().toShort())
                frac += step
            }
            frac -= 1.0
            prevL = l; prevR = r
            i++
        }
        lastL = prevL; lastR = prevR
        val chunk = out.array().copyOf(out.position())
        val ck = Chunk(chunk, inUs)
        if (!queue.offer(ck)) { queue.poll(); queue.offer(ck) }
    }
}
