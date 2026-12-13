/* An LG TV's own remote-control connection (SSAP: JSON over a WebSocket on port 3001), as LG's ThinQ app and other
   phone remotes use it.  Here it is only for Listen on this phone (SoundShare.kt): pairing (the viewer presses Allow
   on the TV once; the TV hands back a client key), plain requests, and subscriptions.

   Every message has an id; the TV answers with the same id ("response", "registered" or "error"), and a subscription
   keeps answering with its id until the connection closes.  A reader thread hands each answer to whoever waits. */
package app.tivibro.phone.listen

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

class SsapException(message: String, val denied: Boolean = false) : IOException(message)

class Ssap private constructor(private val ws: WsClient) {
    private val waiting = ConcurrentHashMap<String, CompletableDeferred<JSONObject>>()
    private val subs = ConcurrentHashMap<String, (JSONObject) -> Unit>()
    private val ids = AtomicInteger(1)
    @Volatile var closed = false; private set
    /** Called once when the connection ends (the TV went off, the network dropped, or [close]). */
    var onClosed: () -> Unit = {}

    val pin: String get() = ws.seenPin
    val phoneAddress: String get() = ws.localAddress

    companion object {
        /** What Listen on this phone asks the TV for when pairing (shown on the TV's Allow prompt). */
        private val PERMISSIONS = listOf("CONTROL_AUDIO", "CONTROL_USER_INFO")

        /**
         * Connects to the TV: the secure port first, then the plain one older TVs have.  [pin]: the certificate seen
         * when pairing (empty the first time).
         */
        suspend fun connect(host: String, pin: String): Ssap = withContext(Dispatchers.IO) {
            val ws = try { WsClient.open(host, 3001, true, pin) } catch (e: IOException) {
                if (pin.isNotEmpty()) throw e      // paired over the secure port: never fall back to the plain one
                WsClient.open(host, 3000, false, "")
            }
            Ssap(ws).also { it.startReader() }
        }
    }

    // Reads every message from the TV and passes it on, until the connection ends.
    private fun startReader() = Thread({
        try {
            while (true) {
                val text = ws.receive() ?: break
                val j = runCatching { JSONObject(text) }.getOrNull() ?: continue
                val id = j.optString("id")
                subs[id]?.let { cb -> runCatching { cb(j) } }
                val w = waiting[id] ?: continue
                // Unpaired, the first answer only says the Allow prompt is up; the real one follows.
                if (j.optString("type") == "response" && j.optJSONObject("payload").isPairPrompt()) promptCb?.invoke()
                else { waiting.remove(id); w.complete(j) }
            }
        } catch (_: Exception) {
        } finally {
            closed = true
            waiting.values.forEach { it.completeExceptionally(SsapException("The TV closed the connection")) }
            waiting.clear()
            runCatching { onClosed() }
        }
    }, "ssap-reader").apply { isDaemon = true }.start()

    private var promptCb: (() -> Unit)? = null
    // The TV's first answer to an unpaired register: "an Allow prompt is on screen now", not the end of it.
    private fun JSONObject?.isPairPrompt() = this?.optString("pairingType") == "PROMPT"

    private fun nextId(prefix: String) = prefix + "_" + ids.getAndIncrement()

    // Sends one message and waits for its answer.
    private suspend fun call(msg: JSONObject, timeoutMs: Long): JSONObject {
        val id = msg.getString("id")
        val w = CompletableDeferred<JSONObject>()
        waiting[id] = w
        withContext(Dispatchers.IO) { ws.send(msg.toString()) }
        return try { withTimeout(timeoutMs) { w.await() } }
        // A timeout is a cancellation to coroutines; callers should see it as the TV not answering, not as a stop.
        catch (e: kotlinx.coroutines.TimeoutCancellationException) { throw SsapException("The TV didn't answer") }
        finally { waiting.remove(id) }
    }

    /**
     * Pairs, or (with a [key] from before) signs in again.  Unpaired, the TV shows an Allow prompt: [onPrompt] tells
     * the viewer, and this waits up to a minute for their answer.  Returns the client key to keep.
     */
    suspend fun register(key: String, onPrompt: () -> Unit): String {
        promptCb = onPrompt
        val manifest = JSONObject().put("manifestVersion", 1).put("appVersion", "1.0").put("permissions", JSONArray(PERMISSIONS))
        val payload = JSONObject().put("pairingType", "PROMPT").put("manifest", manifest)
        if (key.isNotEmpty()) payload.put("client-key", key)
        val r = call(JSONObject().put("id", nextId("reg")).put("type", "register").put("payload", payload), 65_000)
        promptCb = null
        if (r.optString("type") == "error") throw SsapException(r.optString("error"), denied = r.optString("error").contains("denied", true) || r.optString("error").startsWith("403"))
        return r.optJSONObject("payload")?.optString("client-key").orEmpty().ifEmpty { throw SsapException("The TV didn't pair") }
    }

    /** One request; returns the TV's answer (its "payload").  An "error" answer throws. */
    suspend fun request(uri: String, payload: JSONObject = JSONObject(), timeoutMs: Long = 6000): JSONObject {
        val r = call(JSONObject().put("id", nextId("req")).put("type", "request").put("uri", uri).put("payload", payload), timeoutMs)
        if (r.optString("type") == "error") throw SsapException(r.optString("error"))
        return r.optJSONObject("payload") ?: JSONObject()
    }

    /** Subscribes: [cb] gets every answer's payload (on the reader thread), the first one included. */
    fun subscribe(uri: String, payload: JSONObject, cb: (JSONObject) -> Unit) {
        val id = nextId("sub")
        subs[id] = { j -> cb(j.optJSONObject("payload") ?: JSONObject().put("returnValue", false).put("errorText", j.optString("error"))) }
        ws.send(JSONObject().put("id", id).put("type", "subscribe").put("uri", uri).put("payload", payload).toString())
    }

    fun close() { closed = true; ws.close() }
}
