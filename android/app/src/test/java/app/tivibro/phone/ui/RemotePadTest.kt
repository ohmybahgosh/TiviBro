package app.tivibro.phone.ui

import org.junit.Assert.assertEquals
import org.junit.Test

/** The Remote's pad: which part a touch lands in (RemotePad.kt padPart). */
class RemotePadTest {
    @Test fun middleIsOk() {
        assertEquals("ok", padPart(0f, 0f, 50f))
        assertEquals("ok", padPart(30f, -30f, 50f))
    }

    @Test fun eachQuarterIsItsArrow() {
        assertEquals("up", padPart(10f, -120f, 50f))
        assertEquals("down", padPart(-10f, 120f, 50f))
        assertEquals("left", padPart(-120f, 30f, 50f))
        assertEquals("right", padPart(120f, -30f, 50f))
    }

    @Test fun cornersGoToTheNearerArrow() {
        assertEquals("right", padPart(100f, 90f, 50f))
        assertEquals("down", padPart(90f, 100f, 50f))
    }
}
