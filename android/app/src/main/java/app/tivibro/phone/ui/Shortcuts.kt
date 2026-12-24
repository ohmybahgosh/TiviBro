/* The shortcuts on each TV's card on the home screen, and which ones this TV can use: Sports needs a TV
   new enough to have it, On now a TMDB token on the TV, Movies and Shows a provider that has them, My media a media source, Plex a Plex
   server added on the TV, Jellyfin a Jellyfin server and library, Recordings a USB
   drive in the TV (or recordings on one).  Kept apart
   from the drawing (HomeScreen.kt) so it can be tested. */
package app.tivibro.phone.ui

import app.tivibro.phone.tr

import app.tivibro.phone.proto.NowState

enum class Shortcut {
    REMOTE, GUIDE, SPORTS, ON_NOW, VOD, MEDIA, PLEX, JELLYFIN, REMINDERS, RECORDINGS, EDITOR, BACKUPS, SETTINGS;

    /** The name shown.  Read each time, not kept: the app's language can change while the app stays in memory. */
    val label: String get() = when (this) {
        REMOTE -> tr("Remote")
        GUIDE -> tr("Guide")
        SPORTS -> tr("Sports")
        ON_NOW -> tr("On now")
        VOD -> tr("Movies and Shows")
        MEDIA -> tr("My media")
        PLEX -> "Plex"
        JELLYFIN -> "Jellyfin"
        REMINDERS -> tr("Reminders")
        RECORDINGS -> tr("Recordings")
        EDITOR -> tr("Edit channels")
        BACKUPS -> tr("Backups")
        SETTINGS -> tr("Settings")
    }

    companion object {
        /** What the TV said it has ([caps] null: not known yet, so only the ones every TV has, plus Movies and Shows). */
        fun forTv(caps: NowState?): List<Shortcut> = entries.filter { s ->
            when (s) {
                SPORTS -> caps?.sports == true
                ON_NOW -> caps?.onnow == true
                VOD -> caps?.movies != false || caps?.series != false
                MEDIA -> caps?.media == true
                PLEX -> caps?.plex == true
                JELLYFIN -> caps?.jellyfin == true
                RECORDINGS -> caps?.rec == true
                else -> true
            }
        }

        /** The tab of the TV screen a shortcut opens (TvScreen's tab ids), or null for its own screen.
         *  The ids are the English names, never translated: a translated one matches no tab and opens the Remote. */
        fun tab(s: Shortcut, caps: NowState?): String? = when (s) {
            REMOTE -> "Remote"
            GUIDE -> "Guide"
            SPORTS -> "Sports"
            ON_NOW -> "On now"
            VOD -> if (caps?.movies == false && caps?.series != false) "Shows" else "Movies"
            MEDIA -> "My media"
            PLEX -> "Plex"
            JELLYFIN -> "Jellyfin"
            SETTINGS -> "Settings"
            else -> null
        }
    }
}
