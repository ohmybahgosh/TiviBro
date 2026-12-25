/* Pairing by the TV's QR code: the address in the code is only a first guess, and headers are never translated. */
package app.tivibro.phone

import app.tivibro.phone.proto.Found
import app.tivibro.phone.proto.PairLink
import app.tivibro.phone.proto.Pairing
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.net.InetAddress
import java.net.ServerSocket
import kotlin.concurrent.thread

class PairScanTest {
    private val id = "0123456789abcdef"
    private fun link(port: Int) = PairLink("127.0.0.1", port, id, "ACDEFHJKMNPQ", "TV")
    private val elsewhere = listOf(Found("ffffffffffffffff", "Another TV", "192.168.1.9", 47810, ""), Found(id, "TV", "192.168.1.20", 47811, ""))

    // A stand-in TV that answers /v1/hello with [tv] as its id.
    private fun <T> answering(tv: String, run: (Int) -> T): T = ServerSocket(0, 5, InetAddress.getByName("127.0.0.1")).use { s ->
        thread(isDaemon = true) {
            runCatching {
                while (true) s.accept().use { c ->
                    val r = c.getInputStream().bufferedReader(); while (!r.readLine().isNullOrEmpty()) { /* the request's lines */ }
                    val b = "{\"app\":\"TiviBro\",\"id\":\"$tv\",\"name\":\"TV\"}"
                    c.getOutputStream().write("HTTP/1.1 200 OK\r\nContent-Length: ${b.length}\r\nConnection: close\r\n\r\n$b".toByteArray())
                }
            }
        }
        run(s.localPort)
    }
    private fun closedPort() = ServerSocket(0).use { it.localPort }

    @Test fun theCodesOwnAddressWhenItAnswers() =
        answering(id) { p -> assertEquals("127.0.0.1" to p, Pairing.locate(link(p)) { error("no search needed") }) }

    @Test fun searchedForWhenTheCodesAddressIsDead() =
        assertEquals("192.168.1.20" to 47811, Pairing.locate(link(closedPort())) { elsewhere })

    @Test fun searchedForWhenAnotherTvAnswersThere() =
        answering("eeeeeeeeeeeeeeee") { p -> assertEquals("192.168.1.20" to 47811, Pairing.locate(link(p)) { elsewhere }) }

    // Not found either (or the search failed): the code's address again, whose error is then shown.
    @Test fun theCodesAddressWhenNothingIsFound() {
        val p = closedPort()
        assertEquals("127.0.0.1" to p, Pairing.locate(link(p)) { emptyList() })
        assertEquals("127.0.0.1" to p, Pairing.locate(link(p)) { error("no network") })
    }

    /* A header's name in the phone's language ("Hyväksy" for Accept) isn't a header: Android refused the request, and
       every update check and download failed on a phone in Finnish. */
    @Test fun headersAreNotTranslated() {
        val bad = File("src").walk().filter { it.extension == "kt" }.filter { Regex("etRequestProperty\\(\\s*trn?\\(").containsMatchIn(it.readText()) && it.name != "PairScanTest.kt" }.map { it.name }.toList()
        assertTrue(bad.toString(), bad.isEmpty())
    }
}
