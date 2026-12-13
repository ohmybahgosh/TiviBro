/* A small WebSocket client (RFC 6455), just enough to talk to an LG TV's own remote-control port (SSAP, Ssap.kt):
   text messages, ping and pong, close.  The app has no web library, and the TV's port needs nothing more.

   The TV's secure port (3001) has a self-signed certificate, so ordinary checks would always fail.  Instead the phone
   trusts the certificate it saw the first time (when the viewer pressed Allow on the TV) and only that one after:
   [pin] is its SHA-256, kept with the TV's other secrets (TvStore). */
package app.tivibro.phone.listen

import java.io.BufferedInputStream
import java.io.DataInputStream
import java.io.IOException
import java.io.OutputStream
import java.net.InetSocketAddress
import java.net.Socket
import java.security.MessageDigest
import java.security.SecureRandom
import java.security.cert.CertificateException
import java.security.cert.X509Certificate
import java.util.Base64
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocket
import javax.net.ssl.X509TrustManager

class WsClient private constructor(private val sock: Socket) {
    private val input = DataInputStream(BufferedInputStream(sock.getInputStream()))
    private val out: OutputStream = sock.getOutputStream()
    private val rnd = SecureRandom()

    /** The certificate's SHA-256 (hex) on the secure port, empty on the plain one. */
    var seenPin: String = ""; private set

    /** This phone's address on the TV's network (where the TV can reach it). */
    val localAddress: String get() = sock.localAddress.hostAddress ?: ""

    companion object {
        /**
         * Opens ws(s)://[host]:[port]/.  [pin]: the certificate seen before (empty: trust the first one, and read
         * it from [seenPin] afterwards).  Throws [IOException] when the TV can't be reached or the certificate changed.
         */
        fun open(host: String, port: Int, secure: Boolean, pin: String, timeoutMs: Int = 5000): WsClient {
            val raw = Socket().apply { connect(InetSocketAddress(host, port), timeoutMs); soTimeout = timeoutMs; tcpNoDelay = true }
            var seen = ""
            val s: Socket = if (!secure) raw else {
                val tm = PinTrust(pin) { seen = it }
                val ctx = SSLContext.getInstance("TLS").apply { init(null, arrayOf(tm), SecureRandom()) }
                (ctx.socketFactory.createSocket(raw, host, port, true) as SSLSocket).apply { startHandshake() }
            }
            return WsClient(s).also { it.seenPin = seen; it.handshake(host, port) }
        }

        private fun hex(b: ByteArray) = b.joinToString("") { "%02x".format(it) }
    }

    /** Trusts one certificate: the pinned one, or (no pin yet) whatever the TV shows, which the caller then keeps. */
    private class PinTrust(private val pin: String, private val seen: (String) -> Unit) : X509TrustManager {
        override fun checkClientTrusted(chain: Array<out X509Certificate>?, authType: String?) = throw CertificateException("not a server")
        override fun checkServerTrusted(chain: Array<out X509Certificate>?, authType: String?) {
            val leaf = chain?.firstOrNull() ?: throw CertificateException("no certificate")
            val h = hex(MessageDigest.getInstance("SHA-256").digest(leaf.encoded))
            if (pin.isNotEmpty() && pin != h) throw CertificateException("The TV's certificate changed")
            seen(h)
        }
        override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()
    }

    // The opening request, and the TV's "101 Switching Protocols" answer.
    private fun handshake(host: String, port: Int) {
        val key = Base64.getEncoder().encodeToString(ByteArray(16).also { rnd.nextBytes(it) })
        out.write(("GET / HTTP/1.1\r\nHost: $host:$port\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n" +
            "Sec-WebSocket-Key: $key\r\nSec-WebSocket-Version: 13\r\n\r\n").toByteArray(Charsets.US_ASCII))
        out.flush()
        val status = readLine()
        if (!status.contains(" 101")) throw IOException("The TV refused: $status")
        while (readLine().isNotEmpty()) { /* the rest of the answer's headers */ }
        sock.soTimeout = 0    // from here on, reads wait for the TV (the reader runs on its own thread)
    }

    private fun readLine(): String {
        val sb = StringBuilder()
        while (true) {
            val c = input.read()
            if (c < 0) throw IOException("The TV closed the connection")
            if (c == '\n'.code) return sb.toString().trimEnd('\r')
            sb.append(c.toChar())
        }
    }

    /** Sends one text message (a client must mask what it sends). */
    @Synchronized
    fun send(text: String) = frame(0x1, text.toByteArray(Charsets.UTF_8))

    // One frame: FIN set, the given opcode, masked payload.
    @Synchronized
    private fun frame(op: Int, data: ByteArray) {
        val head = java.io.ByteArrayOutputStream()
        head.write(0x80 or op)
        when {
            data.size < 126 -> head.write(0x80 or data.size)
            data.size < 65536 -> { head.write(0x80 or 126); head.write(data.size shr 8); head.write(data.size and 0xff) }
            else -> { head.write(0x80 or 127); for (i in 7 downTo 0) head.write(((data.size.toLong() shr (8 * i)) and 0xff).toInt()) }
        }
        val mask = ByteArray(4).also { rnd.nextBytes(it) }
        head.write(mask)
        val body = ByteArray(data.size) { (data[it].toInt() xor mask[it % 4].toInt()).toByte() }
        out.write(head.toByteArray()); out.write(body); out.flush()
    }

    /**
     * Waits for the next whole text message (pieces joined, pings answered).  null: the TV closed the connection.
     */
    fun receive(): String? {
        val msg = java.io.ByteArrayOutputStream()
        while (true) {
            val b0 = input.read(); if (b0 < 0) return null
            val b1 = input.readUnsignedByte()
            val op = b0 and 0x0f
            var len = (b1 and 0x7f).toLong()
            if (len == 126L) len = input.readUnsignedShort().toLong() else if (len == 127L) len = input.readLong()
            if (len > 4_000_000) throw IOException("Message too large")
            val mask = if (b1 and 0x80 != 0) ByteArray(4).also { input.readFully(it) } else null
            val data = ByteArray(len.toInt()).also { input.readFully(it) }
            if (mask != null) for (i in data.indices) data[i] = (data[i].toInt() xor mask[i % 4].toInt()).toByte()
            when (op) {
                0x8 -> { runCatching { frame(0x8, ByteArray(0)) }; return null }
                0x9 -> frame(0xA, data)
                0xA -> {}
                else -> { msg.write(data); if (b0 and 0x80 != 0) return msg.toString(Charsets.UTF_8.name()) }
            }
        }
    }

    fun close() { runCatching { frame(0x8, ByteArray(0)) }; runCatching { sock.close() } }
}
