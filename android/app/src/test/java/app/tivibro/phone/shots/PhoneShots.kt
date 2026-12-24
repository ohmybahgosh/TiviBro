/* The phone app's main screens drawn on the JVM with made-up data (Robolectric's native graphics), so their layout can
   be looked at without a phone: the home screen's TV card, Search, the remote's second page and the guide.  Only with
   TB_SHOTS set (a folder): TB_SHOTS=/tmp/shots gradle :app:testDebugUnitTest --tests '*PhoneShots*'.  Each test draws
   one screen into <folder>/<name>.png at 390 x 844 dp (3x). */
package app.tivibro.phone.shots

import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.unit.dp
import app.tivibro.phone.proto.Chan
import app.tivibro.phone.proto.FindChan
import app.tivibro.phone.proto.FindProg
import app.tivibro.phone.proto.FindResult
import app.tivibro.phone.proto.GuideRow
import app.tivibro.phone.proto.NowState
import app.tivibro.phone.proto.Prog
import app.tivibro.phone.proto.ProgMovie
import app.tivibro.phone.proto.Programme
import app.tivibro.phone.proto.Tv
import app.tivibro.phone.proto.VodItem
import app.tivibro.phone.ui.GoTile
import app.tivibro.phone.ui.GuideChannelRow
import app.tivibro.phone.ui.HomeScreen
import app.tivibro.phone.ui.Ink
import app.tivibro.phone.ui.TextHi
import app.tivibro.phone.ui.Power
import app.tivibro.phone.ui.QuickItem
import app.tivibro.phone.ui.QuickTile
import app.tivibro.phone.ui.QuickTileButton
import app.tivibro.phone.ui.Results
import app.tivibro.phone.ui.TbTheme
import app.tivibro.phone.ui.TvUi
import org.junit.Assume
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [33], qualifiers = "w390dp-h844dp-xxhdpi")
class PhoneShots {
    @get:Rule val rule = createAndroidComposeRule<ComponentActivity>()
    private val out = System.getenv("TB_SHOTS").orEmpty()
    private val now = System.currentTimeMillis()
    private val hour = 3_600_000L
    private val start = now - now % (30 * 60_000L)

    // Draws [content] in the app's theme and saves it as <out>/<name>.png.
    private fun shot(name: String, content: @Composable () -> Unit) {
        Assume.assumeTrue("TB_SHOTS not set", out.isNotBlank())
        // In a Surface, as the app's Scaffold gives its screens: the text colour comes from it.
        rule.setContent { TbTheme { Surface(color = Ink, contentColor = TextHi, modifier = Modifier.fillMaxSize()) { Column { content() } } } }
        rule.waitForIdle()
        val v = rule.activity.window.decorView
        val b = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888)
        v.draw(Canvas(b))
        File(out).mkdirs()
        File(out, "$name.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }

    @Test fun home() = shot("home") {
        val tv = Tv("t1", "Living room TV", "192.168.1.20", 47810, "p1", ByteArray(32), model = "OLED65")
        val caps = NowState(rev = 1, open = true, channelKey = "c1", channel = "Nova News 24", number = "1", now = Prog("Morning Briefing", start, start + hour),
            movies = true, series = true, media = true, onnow = true, plex = true, sports = true, rec = true)
        HomeScreen(listOf(TvUi(tv, Power.ON, tivibroOpen = true, caps = caps)), SnackbarHostState(), null, onRefresh = {}, onAdd = {}, onScan = {}, onFind = {}, onEditor = {},
            onTab = { _, _ -> }, onReminders = {}, onOpen = {}, onWake = {}, onForget = {}, onTile = {}, onRepair = {}, onBackups = {})
    }

    @Test fun search() = shot("search") {
        fun p(t: String, s: Long, e: Long, ep: String = "") = Programme(t, s, e, ep = ep)
        val r = FindResult("harbor",
            listOf(FindChan("c9", "Harbor TV", "212", "", "HD", "Harbor Nights", start, start + hour), FindChan("c8", "Harbor City News", "218", "", "", "", 0, 0)),
            listOf(FindProg("c5", "Metro Sports 1", "5", "", p("Harbor Hawks at Ridge Rams", start, start + 3 * hour)), FindProg("c4", "Kids Plus", "4", "", p("Starlight Harbor", start, start + hour / 2, "S2 E4"))),
            listOf(FindProg("c4", "Kids Plus", "4", "", p("Starlight Harbor", start + hour, start + hour * 3 / 2, "S2 E5"))),
            listOf(VodItem("m1", "Harbor Lights", "", "7.1", "2025", 0), VodItem("m2", "Safe Harbor", "", "6.4", "2019", 0), VodItem("m3", "The Harbor Run", "", "", "2022", 0)),
            listOf(VodItem("s1", "Starlight Harbor", "", "8.1", "2021", 0)))
        Results(r, "all", "", now, onChan = { _, _ -> }, onProg = {}, onProgInfo = {}, onVod = { _, _ -> }, onMore = {})
    }

    @Test fun remotePage2() = shot("remote-page-2") {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                QuickTileButton(QuickItem("dialog", "Dialogue boost", "High", true), Modifier.weight(1f)) {}
                QuickTileButton(QuickItem("rec", "Record", "Until 7:00 AM", false), Modifier.weight(1f)) {}
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                QuickTileButton(QuickItem("subs", "Subtitles", "Off", false), Modifier.weight(1f)) {}
                QuickTileButton(QuickItem("info", "Stream info", "1080p · H.264", false), Modifier.weight(1f)) {}
            }
            Column(Modifier.fillMaxWidth()) {
                GoTile("guide", "Guide", QuickTile("Next: Business Hour", "7:00 AM  Nova News 24"), Modifier.fillMaxWidth(), {}, {})
                GoTile("onnow", "On now", QuickTile("47 movies on now", "Paper Kingdoms  ·  Cine 2"), Modifier.fillMaxWidth(), {}, {})
                GoTile("sports", "Sports", QuickTile("Hawks vs Rams", "7:00 PM"), Modifier.fillMaxWidth(), {}, {})
            }
        }
    }

    @Test fun guide() = shot("guide") {
        val kid = Programme("Starlight Harbor", start, start + hour / 2, "Fog rolls in the night the old bell goes quiet, and the crew has to ring the harbor safe by hand.", kind = "c", isNew = true, ep = "S2 E4",
            movie = ProgMovie("", "2021", "Animation, Kids", "8.1", series = true, network = "Kids Plus", cert = "TV-Y7"), epTitle = "The Fog Bell")
        val film = Programme("Paper Kingdoms", start - hour / 4, start + 7 * hour / 4, "Two cousins build a city out of paper, and one windy night it starts building itself.", kind = "m",
            movie = ProgMovie("", "2023", "Adventure, Family", "7.4", cert = "PG"))
        val news = Programme("Morning Briefing", start, start + hour, "The day's top stories, weather and traffic in one quick hour.", kind = "n")
        Column {
            GuideChannelRow(Chan("c1", "Nova News 24", "1", "", false, null), GuideRow("c1", listOf(news, Programme("Business Hour", start + hour, start + 2 * hour), Programme("The Debate Room", start + 2 * hour, start + 3 * hour)), false, quality = "FHD"),
                true, now, now, {}, {}, {}, {})
            GuideChannelRow(Chan("c4", "Kids Plus", "4", "", false, null), GuideRow("c4", listOf(kid, Programme("Gull Overboard", start + hour / 2, start + hour), Programme("Lanterns Out", start + hour, start + 3 * hour / 2)), false, quality = "HD"),
                false, now, now, {}, {}, {}, {})
            GuideChannelRow(Chan("c6", "Cine 2", "6", "", false, null), GuideRow("c6", listOf(film, Programme("Midnight Ferry", start + 7 * hour / 4, start + 4 * hour)), false, quality = "4K"),
                false, now, now, {}, {}, {}, {})
        }
    }
}
