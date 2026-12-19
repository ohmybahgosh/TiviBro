/* An LG TV's own Sound Share (what LG's ThinQ app calls "listen through your phone"): the TV records its sound output
   and streams it to the phone.  It is the whole TV's sound, as heard, so channel changes, seeks and other apps carry
   straight on.  No root: it goes through the TV's remote-control connection (Ssap.kt), after one Allow on the TV.

   How the TV's soundshare service wants it (worked out on a C2, Dec 2026; see claude/listen-on-phone.md):
   1. Pair with CONTROL_AUDIO and CONTROL_USER_INFO, and give the client key a user name (user/setUserInfo): the
      service won't trust a key without one.
   2. Subscribe getExecutableStatus and getStreamOutStatus, each with {deviceParam:{key}}.  The first says "client key
      is not ready" while the TV's gateway catches up (about a second); that's normal.
   3. Ask startStreamOut soon after: the service starts when first asked and quits itself after 4 s of nothing.
   4. The TV then switches its sound output to "mobile_phone" (its speakers go quiet) and listens on its own TCP port
      9000; the phone connects there and reads raw PCM, 16-bit big-endian, 48 kHz stereo (PcmPlayer.kt).
   5. The remote-control connection must stay open the whole time (the TV stops when it closes).
   6. stopStreamOut ends it, and the TV falls back to its own speakers, not the soundbar or whatever was in use
      before.  So the phone remembers the earlier output and stops by choosing it again (see stop()). */
package app.tivibro.phone.listen

import android.content.Context
import android.os.Build
import app.tivibro.phone.data.TvStore
import app.tivibro.phone.proto.Tv
import app.tivibro.phone.proto.TvClient
import app.tivibro.phone.tr
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONObject
import java.io.IOException
import java.net.InetSocketAddress
import java.net.Socket

class SoundShare(private val context: Context, private val tv: Tv) : SoundSource {
    companion object {
        private const val SS = "ssap://com.webos.service.soundshare/"
        private const val PCM_PORT = 9000
        /** Outputs the TV itself switches to while sharing or after it (never what the viewer had chosen). */
        private val SHARE_OUTPUTS = setOf("mobile_phone", "tv_speaker", "")
    }

    private val store = TvStore(context)
    private var ssap: Ssap? = null
    private var key = ""
    // The share's state as the TV reports it ("IDLE", "RUNNING"), and whether its service answered at all.
    private val state = MutableStateFlow("")
    @Volatile private var stopping = false
    @Volatile private var running = false

    /** Called (once) when the TV ends the share by itself: switched output, turned off, or the connection dropped. */
    override val bigEndian = true
    override var onEnded: (String) -> Unit = {}

    /**
     * Starts the share and returns the connected PCM socket.  [say] reports progress for the Listen sheet (an Allow
     * prompt on the TV the first time).  Throws [IOException] with a message for the viewer when it can't.
     */
    override suspend fun start(say: (String) -> Unit): Socket = withContext(Dispatchers.IO) {
        say(tr("Connecting to the TV…"))
        val s = connect(say)
        ssap = s
        runCatching { s.request("ssap://user/setUserInfo", JSONObject().put("userName", Build.MODEL.take(30).ifBlank { "Phone" }).put("deviceId", tv.phoneId)) }
        rememberOutput(s)
        s.onClosed = { if (!stopping) end(tr("Lost the connection to the TV.")) }
        say(tr("Asking the TV for its sound…"))
        var lastErr = ""
        repeat(2) { attempt ->
            lastErr = askToStart(s) ?: return@withContext openPcm().also { running = true; watch() }
            if (attempt == 0) delay(800)
        }
        throw IOException(lastErr)
    }

    // Signs in to the TV's remote-control connection, pairing (Allow on the TV) when this phone isn't yet.
    private suspend fun connect(say: (String) -> Unit): Ssap {
        val (savedKey, pin) = store.lgPairing(tv.id)
        val s = try { Ssap.connect(tv.host, pin) } catch (e: javax.net.ssl.SSLException) {
            // A new certificate: the TV was reset, or something sits in between.  Forget the pairing; pair afresh.
            store.setLgPairing(tv.id, "", "")
            throw IOException(tr("The TV's identity changed, so this phone forgot it.  Tap Listen here again to pair once more."))
        } catch (e: IOException) {
            throw IOException(tr("Couldn't reach the TV.  Is it on, and on the same network?"))
        }
        try {
            key = s.register(savedKey) { say(tr("Press Allow on the TV to let this phone play its sound.")) }
        } catch (e: SsapException) {
            s.close()
            if (savedKey.isNotEmpty() && !e.denied) store.setLgPairing(tv.id, "", "")
            throw IOException(if (e.denied) tr("The TV said no.  Tap Listen here again and press Allow on the TV.") else tr("The TV didn't pair.  Try again."))
        }
        if (key != savedKey || s.pin != pin) store.setLgPairing(tv.id, key, s.pin)
        return s
    }

    // Notes the TV's sound output now (a soundbar, its speakers…), to put back afterwards.  Kept on the phone too,
    // so it comes back right even if the phone app was closed in the middle of a share.
    private suspend fun rememberOutput(s: Ssap) {
        val now = runCatching { s.request("ssap://com.webos.service.apiadapter/audio/getSoundOutput").optString("soundOutput") }.getOrDefault("")
        if (now !in SHARE_OUTPUTS) prefs().edit().putString("out_" + tv.id, now).apply()
    }
    private fun prefs() = context.getSharedPreferences("listen", Context.MODE_PRIVATE)

    // Puts the TV's sound output back.  Through the same service the output was read from first: the plain
    // ssap://audio/changeSoundOutput knows only the single outputs, so TV speakers and a soundbar together (LG's WOW
    // Orchestra, "tv_speaker_external_arc") never came back after listening on the phone.  The plain one as a fallback.
    private suspend fun setOutput(s: Ssap, out: String) {
        val o = JSONObject().put("output", out)
        val ok = runCatching { s.request("ssap://com.webos.service.apiadapter/audio/changeSoundOutput", o).optBoolean("returnValue", true) }.getOrDefault(false)
        if (!ok) runCatching { s.request("ssap://audio/changeSoundOutput", o) }
    }

    /*
     * One try at starting: subscribes (which starts the TV's service), waits for its key check, asks to start.
     * Returns null once the TV says it's running, or a message for the viewer.
     */
    private suspend fun askToStart(s: Ssap): String? {
        val dp = JSONObject().put("deviceParam", JSONObject().put("key", key))
        state.value = ""
        s.subscribe(SS + "getExecutableStatus", dp) { p -> if (!p.optBoolean("returnValue", true) && looksMissing(p.optString("errorText"))) state.value = "MISSING" }
        delay(700)
        if (state.value == "MISSING") return tr("This TV can't share its sound with a phone.")
        s.subscribe(SS + "getStreamOutStatus", dp) { p ->
            val t = p.optJSONObject("params")?.optJSONObject("typeParams")
            when {
                t?.optString("command") == "streamOutStatus" -> state.value = t.optString("state")
                p.optString("errorText").contains("not running") -> state.value = "GONE"
            }
        }
        withTimeoutOrNull(1500) { state.first { it.isNotEmpty() } }
        val start = JSONObject().put("deviceParam", JSONObject().put("key", key).put("addr", s.phoneAddress).put("port", PCM_PORT.toString()))
        repeat(5) {
            val r = runCatching { s.request(SS + "startStreamOut", start) }.getOrElse { return tr("The TV didn't answer.") }
            val err = r.optString("errorText")
            if (r.optBoolean("returnValue") || err.contains("already started", true)) {
                return if (withTimeoutOrNull(4000) { state.first { it == "RUNNING" || it == "GONE" } } == "RUNNING") null else tr("The TV stopped before sharing its sound.")
            }
            if (looksMissing(err)) return tr("This TV can't share its sound with a phone.")
            if (err.contains("MAX", true)) return tr("The TV is already sharing its sound with another phone.")
            delay(300)      // "client key is not ready": the TV's gateway is still catching up
        }
        return tr("The TV didn't start sharing its sound.  Try again.")
    }

    // The TV has no soundshare service (an older model) or no such method.
    private fun looksMissing(err: String) = listOf("no such", "unknown method", "service does not exist", "not found", "unsupported").any { err.contains(it, true) }

    /*
     * Connects to the TV's PCM port.  The TV opens it on its own main address, which is not always the one the phone
     * talks to: a TV on both Ethernet and Wi-Fi shares on the Ethernet one (a C2, Dec 13).  So it tries the address
     * the phone knows, then every address TiviBro on the TV reports (/v1/info), until one answers.
     */
    private suspend fun openPcm(): Socket {
        val hosts = (listOf(tv.host) + tvAddresses()).distinct()
        var last: Exception? = null
        repeat(8) {
            for (h in hosts) {
                try { return Socket().apply { receiveBufferSize = 64 * 1024; connect(InetSocketAddress(h, PCM_PORT), 2000); soTimeout = 5000 } }
                catch (e: IOException) { last = e }
            }
            delay(300)
        }
        // What went wrong, after the plain words (a test build's only window into the phone's side).
        throw IOException(tr("The TV started sharing, but its sound didn't come through.") + "  (" + last?.javaClass?.simpleName + ": " + last?.message + ")")
    }

    // The TV's other addresses, as TiviBro there reports them (none when TiviBro is closed or too old to say).
    private fun tvAddresses(): List<String> = runCatching {
        val a = TvClient(tv, 4000).info().optJSONArray("ips") ?: return emptyList()
        (0 until a.length()).map { a.optString(it) }.filter { it.isNotBlank() && !it.contains(':') }
    }.getOrDefault(emptyList())

    // While sharing: the TV going back to "IDLE" means it stopped on its own (someone picked another output on the TV).
    private fun watch() = CoroutineScope(Dispatchers.IO).launch {
        state.first { it != "RUNNING" }
        if (!stopping) end(tr("The TV stopped sharing its sound."))
    }

    private fun end(why: String) { if (running) { running = false; onEnded(why) } }

    /**
     * Stops sharing and puts the TV's earlier sound output back, in ONE switch: choosing the soundbar (or whatever it
     * was) while sharing ends the share by itself.  Stopping first would go phone, TV speakers, soundbar: two switches,
     * and each blanks the picture for a moment (a C2 with an eARC soundbar, Dec 13).  Only with no earlier output known
     * does it ask the TV to stop, which lands on its own speakers.  Checked again a few seconds later.  Runs on its own;
     * the caller doesn't wait.
     */
    override fun stop() {
        stopping = true; running = false
        val was = ssap ?: return
        ssap = null
        CoroutineScope(Dispatchers.IO).launch {
            // The connection may have dropped (the reason we're stopping): sign in again, quietly, to tidy up.
            val s = if (!was.closed) was else reconnect() ?: return@launch
            val dp = JSONObject().put("deviceParam", JSONObject().put("key", key))
            val back = prefs().getString("out_" + tv.id, null)?.takeIf { it !in SHARE_OUTPUTS }
            if (back != null) {
                setOutput(s, back)
                withTimeoutOrNull(2500) { state.first { it != "RUNNING" } }
            }
            // Ends it if it's still running (the output didn't change); "no connected device" otherwise, which is fine.
            runCatching { s.request(SS + "stopStreamOut", dp) }
            if (back != null) for (wait in longArrayOf(5_500, 10_000)) {
                delay(wait)
                val now = runCatching { s.request("ssap://com.webos.service.apiadapter/audio/getSoundOutput").optString("soundOutput") }.getOrDefault("?")
                if (now in SHARE_OUTPUTS) setOutput(s, back)
            }
            s.close()
        }
    }

    // A fresh sign-in with the key from before (no Allow prompt), or null if the TV can't be reached.
    private suspend fun reconnect(): Ssap? = withTimeoutOrNull(10_000) {
        runCatching { Ssap.connect(tv.host, store.lgPairing(tv.id).second).also { it.register(key) {} } }.getOrNull()
    }
}
