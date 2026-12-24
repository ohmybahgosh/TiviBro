/* A Settings row as the TV sends it (settings.js rowData): a choice's note for each option (noted, the buffer
   profiles) comes through to the phone's list, and an older TV that sends none leaves the list without notes. */
package app.tivibro.phone

import app.tivibro.phone.ui.SetRow
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [33])
class SetRowNotesTest {
    @Test fun notesForEachOption() {
        val j = JSONObject().put("i", 1).put("kind", "choice").put("label", "Buffer profile").put("cur", 1)
            .put("options", JSONArray(listOf("Automatic", "Balanced")))
            .put("notes", JSONArray(listOf("Learns each provider.", "Starts after 2 seconds.")))
        val r = SetRow.from(j)
        assertEquals(listOf("Automatic", "Balanced"), r.options)
        assertEquals("Starts after 2 seconds.", r.notes[1])
    }

    @Test fun anOlderTvSendsNone() {
        val r = SetRow.from(JSONObject().put("i", 2).put("kind", "choice").put("label", "Aspect").put("options", JSONArray(listOf("Original", "Fill"))))
        assertTrue(r.notes.isEmpty())
    }
}
