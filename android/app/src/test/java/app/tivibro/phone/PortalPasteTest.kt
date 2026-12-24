/* A provider's Stalker message pasted into the add-playlist form goes to the right fields (PortalPaste). */
package app.tivibro.phone

import app.tivibro.phone.ui.PortalPaste
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PortalPasteTest {
    @Test fun aWholeMessage() {
        val p = PortalPaste.of("http://stalker.panel.example:8080/c/\n00:1a:79:12:34:56 - June 2, 2027, 10:44 am\n00:1A:79:AB:CD:EF - December 21, 2026, 11:50 am\n")
        assertEquals("http://stalker.panel.example:8080/c/", p?.portal)
        assertEquals("00:1A:79:12:34:56", p?.mac)
    }

    @Test fun aMacWithItsDate() {
        val p = PortalPaste.of("00-1A-79-12-34-56 - June 2, 2027")
        assertEquals("", p?.portal)
        assertEquals("00:1A:79:12:34:56", p?.mac)
    }

    @Test fun plainTypingStaysAsItIs() {
        assertNull(PortalPaste.of("http://stalker.panel.example:8080/c/"))
        assertNull(PortalPaste.of("00:1A:79:12:34:56"))
        assertNull(PortalPaste.of("00:1A:79:1"))
    }
}
