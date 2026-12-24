/* A Stalker portal's details pasted whole into the add-playlist form (ich0x on discussion #500): a provider's message
   with the portal address on one line and one or more MAC addresses after it, each with its end date.  It ran off the
   end of a one-line field.  The address and the first MAC go to their own fields instead. */
package app.tivibro.phone.ui

/** What was found in pasted text: the portal address and the first MAC address ("" when absent). */
data class PortalPaste(val portal: String, val mac: String) {
    companion object {
        private val URL = Regex("https?://\\S+", RegexOption.IGNORE_CASE)
        private val MAC = Regex("(?<![0-9A-Fa-f:])([0-9A-Fa-f]{2}(?:[:-][0-9A-Fa-f]{2}){5})(?![0-9A-Fa-f:])")

        /** The parts of [text], or null for a plain address or MAC (one line, nothing else in it): typed as it is. */
        fun of(text: String): PortalPaste? {
            val t = text.trim()
            val url = URL.find(t)?.value?.trimEnd(',', ';', '.') ?: ""
            val mac = MAC.find(t)?.groupValues?.get(1)?.replace('-', ':')?.uppercase() ?: ""
            val many = t.contains('\n') || (url.isNotBlank() && mac.isNotBlank()) || (mac.isNotBlank() && t.length > mac.length + 2)
            return if (many && (url.isNotBlank() || mac.isNotBlank())) PortalPaste(url, mac) else null
        }
    }
}
