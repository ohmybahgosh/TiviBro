/* An invisible screen the Listen tile opens for a moment: being on screen is what lets the app start playing the
   TV's sound (Android refuses a background start), so it starts listening and closes at once. */
package app.tivibro.phone.tile

import android.app.Activity
import android.os.Bundle
import app.tivibro.phone.listen.ListenService

class ListenStartActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        intent.getStringExtra("tv")?.let { ListenService.start(this, it) }
        finish()
    }
}
