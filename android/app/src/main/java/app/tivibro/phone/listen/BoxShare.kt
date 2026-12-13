/* An Android TV box's sound on the phone: TiviBro on the box sends what its own player decodes (android/tv
   ListenTap.kt), as LG's Sound Share does on a TV.

   1. Ask TiviBro there ("listen" {on:true}): it answers the port it waits on and a one-time token.
   2. Connect (the address the phone knows, then every address the box reports) and send the token and a newline.
   3. Read raw PCM, 16-bit little-endian, 48 kHz stereo (PcmPlayer.kt).  The box's own sound is off meanwhile.
   Stopping asks TiviBro to let go ("listen" {on:false}); the box also gives its sound back by itself when the
   connection ends, so a phone that just disappears never leaves the box silent. */
package app.tivibro.phone.listen

import app.tivibro.phone.proto.Tv
import app.tivibro.phone.proto.TvClient
import app.tivibro.phone.tr
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.IOException
import java.net.InetSocketAddress
import java.net.Socket

class BoxShare(private val tv: Tv) : SoundSource {
    override val bigEndian = false
    // The box's player hands sound over in bursts (its own sound buffer fills ahead): a bigger cushion, no choppy sound.
    override val cushionMs = 150
    override var onEnded: (String) -> Unit = {}
    @Volatile private var started = false

    override suspend fun start(say: (String) -> Unit): Socket = withContext(Dispatchers.IO) {
        say(tr("Asking the TV for its sound…"))
        val r = runCatching { TvClient(tv, 15_000).ask("listen", JSONObject().put("on", true)) }
            .getOrElse { throw IOException(it.message ?: tr("The TV didn't answer.  Is it on, and on the same network?")) }
        if (r.optBoolean("pending") || r.optBoolean("closed")) throw IOException(tr("TiviBro on the TV didn't answer in time.  Is it open?"))
        val d = r.optJSONObject("data") ?: JSONObject()
        val port = d.optInt("port"); val token = d.optString("token")
        if (port <= 0 || token.isEmpty()) throw IOException(tr("This TiviBro can't send its sound to a phone.  Update it on the box."))
        started = true
        connect(port, token)
    }

    // The box's port, on the address the phone knows and then the others TiviBro there reports, with the token first.
    private suspend fun connect(port: Int, token: String): Socket {
        val hosts = (listOf(tv.host) + addresses()).distinct()
        var last: Exception? = null
        repeat(5) {
            for (h in hosts) {
                try {
                    val s = Socket().apply { receiveBufferSize = 64 * 1024; tcpNoDelay = true; connect(InetSocketAddress(h, port), 2000); soTimeout = 15_000 }   // the box sends silence between channels
                    s.getOutputStream().apply { write((token + "\n").toByteArray()); flush() }
                    return s
                } catch (e: IOException) { last = e }
            }
            delay(300)
        }
        throw IOException(tr("The TV started sharing, but its sound didn't come through.") + "  (" + last?.javaClass?.simpleName + ": " + last?.message + ")")
    }

    private fun addresses(): List<String> = runCatching {
        val a = TvClient(tv, 4000).info().optJSONArray("ips") ?: return emptyList()
        (0 until a.length()).map { a.optString(it) }.filter { it.isNotBlank() && !it.contains(':') }
    }.getOrDefault(emptyList())

    /** Lets the box go (its sound comes back); runs on its own, the caller doesn't wait. */
    override fun stop() {
        if (!started) return
        started = false
        CoroutineScope(Dispatchers.IO).launch { runCatching { TvClient(tv, 8000).ask("listen", JSONObject().put("on", false)) } }
    }
}
