/* Where Listen on the phone gets the TV's sound: an LG TV's own Sound Share (SoundShare.kt) or TiviBro on an Android
   TV box (BoxShare.kt).  Either hands ListenService a connected socket of raw 16-bit 48 kHz stereo PCM. */
package app.tivibro.phone.listen

import java.net.Socket

interface SoundSource {
    /** The samples' byte order on the socket: LG's Sound Share sends big-endian, a box little-endian. */
    val bigEndian: Boolean
    /** Sound kept waiting on the phone, in ms (PcmPlayer): more where it arrives in bursts. */
    val cushionMs: Int get() = 50
    /** Called (once) when the TV ends it by itself, with words for the viewer. */
    var onEnded: (String) -> Unit
    /** Starts the sound and returns the connected PCM socket; [say] reports progress.  Throws with words for the viewer. */
    suspend fun start(say: (String) -> Unit): Socket
    /** Stops it and gives the TV its own sound back; the caller doesn't wait. */
    fun stop()
}
