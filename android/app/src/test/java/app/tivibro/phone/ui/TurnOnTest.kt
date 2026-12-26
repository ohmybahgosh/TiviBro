package app.tivibro.phone.ui

import app.tivibro.phone.proto.Tv
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** When a TV's menu on the home screen offers Turn on. */
class TurnOnTest {
    private val box = Tv("t1", "SHIELD", "192.168.1.20", 47810, "p1", ByteArray(32), box = true)

    @Test fun notWhileItIsOn() = assertFalse(TvUi(box, Power.ON, tivibroOpen = true).offersOn())

    @Test fun whileOffOrNotKnown() {
        assertTrue(TvUi(box, Power.OFF, standby = true).offersOn())
        assertTrue(TvUi(box, Power.CHECKING).offersOn())
    }

    @Test fun notForATvThePhoneCannotWake() = assertFalse(TvUi(Tv("t2", "TV", "192.168.1.21", 47810, "p2", ByteArray(32)), Power.OFF).offersOn())
}
