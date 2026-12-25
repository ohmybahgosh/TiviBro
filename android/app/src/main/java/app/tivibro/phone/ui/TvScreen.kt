/* One TV: what it is showing now (followed with a long poll), typing on the phone into any text box the
   TV is showing, a remote (arrows, OK, Back, channel and volume buttons, menu actions), the TV's own
   channel list to play a channel on the TV and star favorites, the guide (GuideTab.kt), Movies and
   Shows (VodTab.kt), My media and the TV's settings (SettingsTab.kt).  Opens on the tab the home
   screen's shortcut asked for. */
package app.tivibro.phone.ui

import app.tivibro.phone.tr

import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.VolumeOff
import androidx.compose.material.icons.automirrored.rounded.VolumeUp
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.FastForward
import androidx.compose.material.icons.rounded.FastRewind
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Dialpad
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.PowerSettingsNew
import androidx.compose.material.icons.rounded.Keyboard
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowLeft
import androidx.compose.material.icons.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.Subtitles
import androidx.compose.material3.Button
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.SettingsRemote
import androidx.compose.material.icons.rounded.VideoLibrary
import androidx.compose.material.icons.rounded.LiveTv
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material.icons.rounded.StarOutline
import androidx.compose.material.icons.rounded.Menu
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import app.tivibro.phone.proto.TvInput
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.tivibro.phone.proto.Chan
import app.tivibro.phone.proto.Lineup
import app.tivibro.phone.proto.NowState
import app.tivibro.phone.proto.Prog
import app.tivibro.phone.proto.Volume
import app.tivibro.phone.proto.TbException
import coil.compose.AsyncImage
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import androidx.compose.runtime.rememberCoroutineScope
import java.text.DateFormat
import java.util.Date

/** One TV: what it is playing, a remote, and its channels to play on the TV. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TvScreen(
    model: AppModel,
    id: String,
    name: String,
    state: NowState?,
    lineup: Lineup?,
    lineupNote: String,
    volume: Volume?,
    snack: SnackbarHostState,
    onBack: () -> Unit,
    onKey: (String) -> Unit,
    onAction: (String) -> Unit,
    onText: (String) -> Unit,
    onVolume: (String) -> Unit,
    onPlay: (Chan) -> Unit,
    onOpen: () -> Unit,
    onLoadLineup: (Boolean) -> Unit,
    onFav: (Chan, Boolean) -> Unit,
    onType: (TvInput, String, Boolean) -> Unit,
    /** The tab to open on: Remote, Channels, Guide, On now, Movies, Shows, My media or Settings. */
    startTab: String = "Remote",
    /** With startTab Settings: a settings section to open (a TV section id, such as "media"). */
    startSec: String? = null,
    /** Opens one of the phone's own screens: "reminders", "backups" or "editor" (with an editor page id, or ""). */
    onGo: (String, String) -> Unit = { _, _ -> },
    /** Turns the TV off (the remote's power key, after asking). */
    onPowerOff: () -> Unit = {},
) {
    var tab by rememberSaveable { mutableStateOf(startTab.ifBlank { "Remote" }) }
    // A Plex (or Jellyfin) title to open on its tab (from Now on the TV, here or on the home screen).
    var plexOpen by remember { mutableStateOf(if (startTab == "Plex" || startTab == "Jellyfin") startSec else null) }
    LaunchedEffect(tab) { if (tab != "Plex" && tab != "Jellyfin") plexOpen = null }      // opened once: it starts on Home next time
    // A Settings page to open on (the Arrange shelves button on Movies, Shows, My media and Plex): cleared on leaving Settings.
    var setOpen by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(tab) { if (tab != "Settings") setOpen = null }
    val arrange: (String) -> Unit = { pageId -> setOpen = pageId; tab = "Settings" }
    var chanOptions by remember { mutableStateOf<Chan?>(null) }
    var typing by remember { mutableStateOf(false) }
    // The clock, for programme progress: once every 20 seconds is plenty.
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) { while (true) { delay(20_000); now = System.currentTimeMillis() } }
    // The subtitle button beside Now playing: the subtitles and captions of what plays (SubsSheet.kt), and from
    // there a subtitle file from this phone.
    var subsOpen by remember { mutableStateOf(false) }
    var listenOpen by remember { mutableStateOf(false) }
    // The Remote's quick buttons (QuickButtons.kt): what the TV has now, a button's sheet open, the edit list open.
    val quick = remember(id) { QuickLink(model, id) }
    var quickSheet by remember { mutableStateOf<QuickItem?>(null) }
    var quickEdit by remember { mutableStateOf(false) }
    var quickRev by remember { mutableIntStateOf(0) }
    val scope = rememberCoroutineScope()
    val pickSubs = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) scope.launch {
            try { model.say(model.sendSubtitles(id, uri)) }
            catch (e: TbException) { model.say(e.message ?: tr("Couldn't send it.")) }
            catch (e: Exception) { model.say(tr("Couldn't send it.")) }
        }
    }

    /* The tabs in four places along the bottom: Remote, Live (Channels, Guide, On now, Sports), Library (Movies,
       Shows, My media, Plex) and Settings.  Only Live and Library have tabs of their own, as chips under the TV's name;
       Settings has none, so its pages (Plex's settings, say) never sit under a Plex tab.  Each place opens on the tab
       last used in it.  The tabs keep their names as ids: shortcuts and links open them by name. */
    val waiting0 = state == null
    val tabs0 = listOfNotNull("Remote", "Channels", "Guide", "On now".takeIf { state?.onnow == true || waiting0 && tab == "On now" },
        "Sports".takeIf { state?.sports == true || waiting0 && tab == "Sports" },
        "Movies".takeIf { state?.movies != false }, "Shows".takeIf { state?.series != false },
        "My media".takeIf { state?.media == true || waiting0 && tab == "My media" },
        "Plex".takeIf { state?.plex == true || waiting0 && tab == "Plex" },
        "Jellyfin".takeIf { state?.jellyfin == true || waiting0 && tab == "Jellyfin" }, "Settings", "Search")
    val live = listOf("Channels", "Guide", "On now", "Sports").filter { it in tabs0 }
    val lib = listOf("Movies", "Shows", "My media", "Plex", "Jellyfin").filter { it in tabs0 }
    val cur0 = if (tab in tabs0) tab else "Remote"
    // Search (from the home screen's box or the search button up top) is a place of its own, with no tab lit below.
    val place = when (cur0) { in live -> "Live"; in lib -> "Library"; "Settings" -> "Settings"; "Search" -> "Search"; else -> "Remote" }
    var lastLive by rememberSaveable { mutableStateOf("Guide") }
    var lastLib by rememberSaveable { mutableStateOf("Movies") }
    LaunchedEffect(cur0) { if (cur0 in live) lastLive = cur0; if (cur0 in lib) lastLib = cur0 }
    Scaffold(
        containerColor = Ink,
        snackbarHost = { SnackbarHost(snack) },
        bottomBar = {
            Column {
                // Away from the Remote: what the TV plays as one line, tap for the Remote and its full card.
                if (place != "Remote") MiniNow(state, onKey) { tab = "Remote" }
                NavigationBar(containerColor = Panel, tonalElevation = 0.dp) {
                    // Home first: back to the home screen with the TV's card (the screen this one opened from).
                    listOfNotNull("Home", "Remote", "Live", "Library".takeIf { lib.isNotEmpty() }, "Settings").forEach { p ->
                        NavigationBarItem(
                            selected = p == place,
                            onClick = { if (p == "Home") onBack() else tab = when (p) { "Live" -> lastLive.takeIf { it in live } ?: live.first(); "Library" -> lastLib.takeIf { it in lib } ?: lib.first(); else -> p } },
                            icon = { Icon(when (p) { "Home" -> Icons.Rounded.Home; "Live" -> Icons.Rounded.LiveTv; "Library" -> Icons.Rounded.VideoLibrary; "Settings" -> Icons.Rounded.Settings; else -> Icons.Rounded.SettingsRemote }, null) },
                            label = { Text(tr(p), maxLines = 1) },
                            colors = NavigationBarItemDefaults.colors(selectedIconColor = OnAccent, indicatorColor = Accent, selectedTextColor = TextHi, unselectedIconColor = Muted, unselectedTextColor = Muted),
                        )
                    }
                }
            }
        },
        topBar = {
            TopAppBar(
                title = { Text(name, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Rounded.ArrowBack, tr("Back")) } },
                // Search from anywhere on the TV's screen.
                actions = { if (place != "Search") IconButton(onClick = { tab = "Search" }) { Icon(Icons.Rounded.Search, tr("Search"), tint = Muted) } },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Ink),
            )
        },
    ) { pad ->
        Column(Modifier.padding(pad).fillMaxSize()) {
            // The full Now playing card on the Remote; elsewhere it's the line above the bottom bar (MiniNow).
            if (place == "Remote") NowPlaying(state, now, onKey, onOpen, Modifier.padding(16.dp, 4.dp, 16.dp, 8.dp), onSubs = { subsOpen = true }, onPlex = { plexOpen = it; tab = plexTabFor(it) })
            if (state?.busy == true) Surface(color = Panel2, shape = MaterialTheme.shapes.medium, modifier = Modifier.padding(16.dp, 0.dp, 16.dp, 8.dp).fillMaxWidth()) {
                Row(Modifier.padding(14.dp, 10.dp), verticalAlignment = Alignment.CenterVertically) {
                    CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = Accent)
                    Spacer(Modifier.width(12.dp))
                    Text(tr("TiviBro on the TV is busy, for example loading a big playlist.  What you press here goes through when it's done; volume works now."), style = MaterialTheme.typography.bodySmall)
                }
            }
            val inputs = state?.inputs.orEmpty()
            if (inputs.isNotEmpty()) TypeOnTv(inputs, onType, Modifier.padding(16.dp, 0.dp, 16.dp, 8.dp))
            // Movies and Shows only when the provider has them (an older TiviBro doesn't say: both show).
            // Until the TV has said what it has, the tab a shortcut opened stays (tabs0 above).
            val cur = cur0
            // An Android TV box: the remote's buttons are its own remote's (Menu and star, no colour buttons).
            val tvUi = model.tvs.collectAsState().value.firstOrNull { it.tv.id == id }
            val box = tvUi?.tv?.box == true
            // Live's and Library's own tabs as icon chips (TabChips.kt); the Remote and Settings have none.
            if (place == "Live" && live.size > 1) TabChips(live, cur, onPick = { tab = it })
            if (place == "Library" && lib.size > 1) TabChips(lib, cur, onPick = { tab = it })
            // Back from another tab goes to the remote first, then to the TV list.
            BackHandler(enabled = cur != "Remote") { tab = "Remote" }
            LaunchedEffect(cur) { if (cur == "Channels" || cur == "Guide") onLoadLineup(false) }
            when (cur) {
                "Channels" -> Channels(lineup, lineupNote, state?.channelKey.orEmpty(), now, onPlay, onOpen = { onOpen(); onLoadLineup(true) }, onRetry = { onLoadLineup(true) }, onFav = onFav, onOptions = { chanOptions = it })
                "Guide" -> GuideTab(model, id, lineup, lineupNote, state?.channelKey.orEmpty(), now, onPlay, onOpen = { onOpen(); onLoadLineup(true) }, onRetry = { onLoadLineup(true) }, onReminders = { onGo("reminders", "") })
                "On now" -> OnNowTab(model, id, state?.channelKey.orEmpty(), now)
                "Sports" -> SportsTab(model, id, state?.channelKey.orEmpty(), now)
                "Movies" -> VodTab(model, id, "movie", onArrange = { arrange("arrange-movies") })
                "Shows" -> VodTab(model, id, "series", onArrange = { arrange("arrange-shows") })
                "My media" -> if (state?.mediaRows == true) PlexTab(model, id, src = "media", onArrange = { arrange("arrange-media") }) else if ((state?.mediaLibraryVersion ?: 0) >= 2) MyMediaTab(model, id, onArrange = { arrange("arrange-media") }) else VodTab(model, id, "media")
                "Plex" -> key(plexOpen) { PlexTab(model, id, plexOpen, onArrange = { arrange("arrange-plex") }) }
                "Jellyfin" -> key(plexOpen) { PlexTab(model, id, plexOpen, src = "jellyfin", onArrange = { arrange("arrange-jellyfin") }) }
                "Search" -> SearchTab(model, id, state?.channelKey.orEmpty(), now, onPlay = { k, n -> model.playOnTv(id, k, n) })
                "Settings" -> key(setOpen) { SettingsTab(model, id, startSec = setOpen ?: if (startTab == "Settings") startSec else null, onGo = onGo) }
                else -> Remote(volume, onKey, onAction, onVolume, onType = { typing = true }, onPowerOff = onPowerOff, canOff = tvUi?.canOff != false, box = box, onListen = { listenOpen = true },
                    top = { QuickGrid(quick, id, state?.open == true, state?.channelKey.orEmpty() + "|" + state?.vodTitle.orEmpty(), onSubs = { subsOpen = true }, onSheet = { quickSheet = it }, onEdit = { quickEdit = true }, editRev = quickRev) },
                    bottom = { QuickGo(quick, state, onTab = { tab = it }, onOld = onAction) })
            }
        }
    }
    if (typing) TypeDialog(onDismiss = { typing = false }, onSend = { typing = false; onText(it) })
    chanOptions?.let { c -> ChannelSheet(model, id, c, c.k == state?.channelKey, onPlay = { onPlay(c) }, onSchedule = null, onDismiss = { chanOptions = null }) }
    if (listenOpen) ListenSheet(id, onDismiss = { listenOpen = false })
    if (subsOpen) SubsSheet(model, id, onSendFile = { pickSubs.launch(arrayOf("*/*")) }, onDismiss = { subsOpen = false })
    quickSheet?.let { q ->
        key(q.id) {
            QuickSheet(quick, q, onOther = { other -> quickSheet = quick.now?.items?.firstOrNull { it.id == other } ?: QuickItem(other, QuickPrefs.name(other), "", false) },
                onDismiss = { quickSheet = null; scope.launch { quick.ask() } })
        }
    }
    if (quickEdit) QuickEdit(id, name, onDone = { quickEdit = false; quickRev++ })
}

private fun clock(t: Long): String = DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(t))

@Composable
private fun NowPlaying(st: NowState?, now: Long, onKey: (String) -> Unit, onOpen: () -> Unit, modifier: Modifier, onSubs: () -> Unit = {}, onPlex: (String) -> Unit = {}) {
    Surface(color = Panel, shape = MaterialTheme.shapes.medium, modifier = modifier.fillMaxWidth()) {
        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
            when {
                st == null -> {
                    CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp); Spacer(Modifier.width(12.dp))
                    Text(tr("Connecting to the TV…"), color = Muted)
                }
                !st.open -> {
                    Column(Modifier.weight(1f)) {
                        Text(tr("TiviBro is closed on the TV"), fontWeight = FontWeight.SemiBold)
                        Text(tr("Any button opens it."), color = Muted, style = MaterialTheme.typography.bodySmall)
                    }
                    Button(onClick = onOpen) { Text(tr("Open TiviBro")) }
                }
                st.vodTitle.isNotBlank() -> {
                    if (hasPoster(st)) {
                        // Tapping a Plex title's poster opens its page on the Plex tab.
                        val sec = plexOpenSec(st)
                        NowPoster(st, Modifier.size(52.dp, 78.dp).clip(RoundedCornerShape(6.dp)).then(if (sec != null) Modifier.clickable { onPlex(sec) } else Modifier))
                        Spacer(Modifier.width(10.dp))
                    }
                    Column(Modifier.weight(1f)) {
                        Text(st.vodTitle, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        if (st.vodDur > 0) {
                            Spacer(Modifier.height(8.dp))
                            LinearProgressIndicator(progress = { (st.vodPos.toFloat() / st.vodDur).coerceIn(0f, 1f) }, color = Accent, trackColor = Panel2, modifier = Modifier.fillMaxWidth())
                        }
                    }
                    SubsButton(onSubs)
                    PlayPause(st.paused, onKey)
                }
                st.channel.isNotBlank() -> {
                    // A movie or show on the channel: its poster, as the TV's guide shows it; else the channel's logo.
                    if (hasPoster(st)) NowPoster(st, Modifier.size(52.dp, 78.dp).clip(RoundedCornerShape(6.dp)))
                    else Logo(st.logo, st.number, 48.dp)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        // LIVE before the channel while what's on is on, as the TV's info bar shows it.
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            val on = st.now?.let { now >= it.start && now < it.end } == true
                            if (on) {
                                Text(tr("LIVE"), color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 10.sp,
                                    modifier = Modifier.clip(RoundedCornerShape(4.dp)).background(Bad).padding(horizontal = 5.dp, vertical = 1.dp))
                                Spacer(Modifier.width(6.dp))
                            }
                            Text((if (st.number.isNotBlank()) st.number + "  " else "") + st.channel, color = Muted, style = MaterialTheme.typography.labelMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        Text(st.now?.title ?: tr("No guide information"), fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        val p = st.now
                        if (p != null && p.end > p.start) {
                            Spacer(Modifier.height(6.dp))
                            LinearProgressIndicator(progress = { ((now - p.start).toFloat() / (p.end - p.start)).coerceIn(0f, 1f) }, color = Accent, trackColor = Panel2, modifier = Modifier.fillMaxWidth())
                            Text(clock(p.start) + " – " + clock(p.end) + (st.next?.let { "   ·   " + tr("Up next") + " " + clock(it.start) + "  " + it.title } ?: ""), color = Muted, style = MaterialTheme.typography.labelSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                    SubsButton(onSubs)
                    PlayPause(st.paused, onKey)
                }
                else -> Text(when (st.tab) { "guide" -> tr("TiviBro: the guide"); "search" -> "TiviBro: search"; "settings" -> "TiviBro: settings"; "movies" -> "TiviBro: movies"; "shows" -> "TiviBro: shows"; "media" -> tr("TiviBro: my media"); else -> tr("TiviBro is open") }, color = Muted)
            }
        }
    }
}

/** What the TV plays, as one line above the bottom bar away from the Remote: tap for the Remote's full card. */
@Composable
private fun MiniNow(st: NowState?, onKey: (String) -> Unit, onRemote: () -> Unit) {
    if (st == null || !st.open) return
    val line = when {
        st.vodTitle.isNotBlank() -> st.vodTitle
        st.channel.isNotBlank() -> (if (st.number.isNotBlank()) st.number + "  " else "") + st.channel + (st.now?.title?.let { "  ·  $it" } ?: "")
        else -> return
    }
    Surface(color = Panel2, onClick = onRemote, modifier = Modifier.fillMaxWidth()) {
        Row(Modifier.padding(16.dp, 4.dp, 4.dp, 4.dp), verticalAlignment = Alignment.CenterVertically) {
            if (st.vodTitle.isBlank()) { Logo(st.logo, st.number, 32.dp); Spacer(Modifier.width(10.dp)) }
            Text(line, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
            PlayPause(st.paused, onKey)
        }
    }
}

/** Subtitles and captions for what the TV plays (SubsSheet). */
@Composable
private fun SubsButton(onSubs: () -> Unit) {
    IconButton(onClick = onSubs) { Icon(Icons.Rounded.Subtitles, tr("Subtitles"), tint = TextHi) }
}

@Composable
private fun PlayPause(paused: Boolean, onKey: (String) -> Unit) {
    IconButton(onClick = { onKey("playpause") }) { Icon(if (paused) Icons.Rounded.PlayArrow else Icons.Rounded.Pause, if (paused) tr("Play") else tr("Pause"), tint = TextHi) }
}

@Composable
fun Logo(url: String, number: String, size: Dp) {
    Box(Modifier.size(size).clip(RoundedCornerShape(10.dp)).background(Panel2), contentAlignment = Alignment.Center) {
        if (number.isNotBlank()) Text(number, color = Muted, style = MaterialTheme.typography.labelSmall, maxLines = 1)
        // A logo of your own sent as a small picture (data:): decoded here, since the image loader reads only links.
        val data = remember(url) { if (url.startsWith("data:image/")) try { val b = android.util.Base64.decode(url.substringAfter(","), android.util.Base64.DEFAULT); android.graphics.BitmapFactory.decodeByteArray(b, 0, b.size)?.asImageBitmap() } catch (e: Exception) { null } else null }
        if (data != null) androidx.compose.foundation.Image(data, null, contentScale = ContentScale.Fit, modifier = Modifier.fillMaxSize().padding(4.dp))
        else if (url.isNotBlank() && !url.startsWith("data:")) AsyncImage(model = url, contentDescription = null, contentScale = ContentScale.Fit, modifier = Modifier.fillMaxSize().padding(4.dp))
    }
}

/* ---------- the remote ---------- */

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun Key(icon: ImageVector?, label: String, onClick: () -> Unit, modifier: Modifier = Modifier, size: Dp = 56.dp, color: Color = Panel2, tint: Color = TextHi, onLong: (() -> Unit)? = null, text: String? = null) {
    val haptic = LocalHapticFeedback.current
    Box(
        modifier.size(size).clip(CircleShape).background(color)
            .combinedClickable(onClickLabel = label, onClick = { haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove); onClick() },
                onLongClick = onLong?.let { l -> { haptic.performHapticFeedback(HapticFeedbackType.LongPress); l() } }),
        contentAlignment = Alignment.Center,
    ) {
        if (icon != null) Icon(icon, label, tint = tint, modifier = Modifier.size(size * 0.46f))
        else Text(text ?: label, color = tint, fontWeight = FontWeight.Bold, fontSize = 15.sp)
    }
}

@Composable
private fun Remote(volume: Volume?, onKey: (String) -> Unit, onAction: (String) -> Unit, onVolume: (String) -> Unit, onType: () -> Unit, onPowerOff: () -> Unit = {},
                   canOff: Boolean = true, box: Boolean = false, onListen: () -> Unit = {}, top: @Composable () -> Unit = {}, bottom: @Composable () -> Unit = {}) {
    var askOff by remember { mutableStateOf(false) }
    if (askOff) AlertDialog(
        onDismissRequest = { askOff = false }, containerColor = Panel,
        title = { Text(tr("Turn the TV off?")) },
        text = { Text(tr("Turn on brings it back.")) },
        confirmButton = { TextButton(onClick = { askOff = false; onPowerOff() }) { Text(tr("Turn off")) } },
        dismissButton = { TextButton(onClick = { askOff = false }) { Text(tr("Cancel")) } },
    )
    /* Two pages, side by side (swipe, or tap the line at the bottom).  The first is the remote itself and never moves:
       it sits at the bottom of the screen, its size set by the phone's screen alone, so the pad stays under the thumb
       whatever shows above it (what's playing, a box to type into).  Everything that comes and goes is on the second. */
    val pager = androidx.compose.foundation.pager.rememberPagerState { 2 }
    val scope = rememberCoroutineScope()
    val screen = androidx.compose.ui.platform.LocalConfiguration.current
    val padSize = minOf((screen.screenWidthDp - 32 - 2 * 64 - 16).dp, (screen.screenHeightDp * 0.36f).dp, 320.dp).coerceAtLeast(190.dp)
    Column(Modifier.fillMaxSize()) {
        androidx.compose.foundation.pager.HorizontalPager(state = pager, modifier = Modifier.weight(1f).fillMaxWidth(), verticalAlignment = Alignment.Bottom) { page ->
            if (page == 0) Column(Modifier.fillMaxSize().padding(16.dp, 4.dp, 16.dp, 6.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Bottom) {
                Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                    Key(Icons.AutoMirrored.Rounded.ArrowBack, tr("Back"), { onKey("back") }, size = 60.dp)
                    Key(Icons.Rounded.Home, tr("Home"), { onAction("home") }, size = 60.dp)      // the TV's start screen (the Guide, or Channels)
                    Key(Icons.Rounded.Keyboard, tr("Type a search"), onType, size = 60.dp)
                    // Listen on this phone (ListenSheet): always here, whatever plays, since it carries all of the TV's sound.  Lit while it plays here.
                    val listen by app.tivibro.phone.listen.ListenService.ui.collectAsState()
                    // On a box too: TiviBro there sends what its own player plays (BoxShare).
                    Key(ListenIcon, tr("Listen on this phone"), onListen, size = 60.dp, color = if (listen.on) Accent else Panel2, tint = if (listen.on) Ink else TextHi)
                    if (canOff) Key(Icons.Rounded.PowerSettingsNew, tr("Turn off"), { askOff = true }, tint = Bad, size = 60.dp)
                }
                Spacer(Modifier.height(18.dp))
                // CH and VOL beside the pad; the pad (RemotePad.kt): each quarter of the circle an arrow, OK in the middle.
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Pill("CH", { onKey("chup") }, { onKey("chdown") }, Icons.Rounded.KeyboardArrowUp, Icons.Rounded.KeyboardArrowDown)
                    DPad(padSize, onKey)
                    Pill(if (volume != null && volume.level >= 0) "${volume.level}" else "VOL", { onVolume("up") }, { onVolume("down") }, Icons.Rounded.Add, Icons.Rounded.Remove)
                }
                Text(tr("Hold OK for options"), color = Muted, style = MaterialTheme.typography.labelSmall, modifier = Modifier.padding(top = 6.dp))
                Spacer(Modifier.height(12.dp))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically) {
                    Key(Icons.Rounded.PlayArrow, tr("Play or pause"), { onKey("playpause") }, size = 60.dp)
                    Key(if (volume?.muted == true) Icons.AutoMirrored.Rounded.VolumeOff else Icons.AutoMirrored.Rounded.VolumeUp, tr("Mute"), { onVolume("mute") }, size = 60.dp,
                        tint = if (volume?.muted == true) Bad else TextHi)
                    // A box's remote has Menu (≡) where an LG remote's Info sits.
                    if (box) Key(Icons.Rounded.Menu, tr("Menu"), { onKey("menu") }, size = 60.dp)
                    else Key(Icons.Rounded.Info, tr("Info"), { onKey("info") }, size = 60.dp)
                }
            } else Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp, 4.dp, 16.dp, 12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                // The quick buttons (QuickGrid), the play keys, the colour keys, the tiles (QuickGo) and channel numbers.
                top()
                Spacer(Modifier.height(14.dp))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Key(Icons.Rounded.FastRewind, tr("Rewind"), { onKey("rew") }, size = 52.dp)
                    Key(Icons.Rounded.PlayArrow, tr("Play or pause"), { onKey("playpause") }, size = 52.dp)
                    Key(Icons.Rounded.FastForward, tr("Fast forward"), { onKey("ff") }, size = 52.dp)
                    Key(if (volume?.muted == true) Icons.AutoMirrored.Rounded.VolumeOff else Icons.AutoMirrored.Rounded.VolumeUp, tr("Mute"), { onVolume("mute") }, size = 52.dp,
                        tint = if (volume?.muted == true) Bad else TextHi)
                    if (box) Key(Icons.Rounded.Menu, tr("Menu"), { onKey("menu") }, size = 52.dp)
                    else Key(Icons.Rounded.Info, tr("Info"), { onKey("info") }, size = 52.dp)
                }
                Spacer(Modifier.height(16.dp))
                // An LG remote's colour buttons; a box's remote has a star button instead (and Info is kept here).
                if (box) Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically) {
                    Key(Icons.Rounded.StarOutline, tr("Favorite"), { onKey("star") }, size = 52.dp)
                    Key(Icons.Rounded.Info, tr("Info"), { onKey("info") }, size = 52.dp)
                } else Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically) {
                    // Round keys with a coloured dot, the way the TV's hints show the colour buttons.
                    listOf("red" to Color(0xFFE5484D), "green" to Color(0xFF30A46C), "yellow" to Color(0xFFF2BD68), "blue" to Color(0xFF3B82F6)).forEach { (k, c) ->
                        Box(Modifier.size(52.dp).clip(CircleShape).background(Panel2).clickable(onClickLabel = k) { onKey(k) }, contentAlignment = Alignment.Center) {
                            Box(Modifier.size(20.dp).clip(CircleShape).background(c))
                        }
                    }
                }
                Spacer(Modifier.height(18.dp))
                bottom()
                Spacer(Modifier.height(14.dp))
                // Channel numbers, like the remote's: tap 1 2 to go to 12.  Last goes back to the channel before.
                Column(verticalArrangement = Arrangement.spacedBy(10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    listOf(listOf("1", "2", "3"), listOf("4", "5", "6"), listOf("7", "8", "9"), listOf("last", "0", "ok")).forEach { row ->
                        Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                            row.forEach { k ->
                                when (k) {
                                    "last" -> Key(Icons.Rounded.History, tr("Last channel"), { onAction("last") }, size = 60.dp)
                                    "ok" -> Key(null, "OK", { onKey("ok") }, size = 60.dp, color = Accent, tint = OnAccent, text = "OK")
                                    else -> Key(null, k, { onKey("num$k") }, size = 60.dp, text = k)
                                }
                            }
                        }
                    }
                }
            }
        }
        // Which page, and the way to the other: two dots and a line to tap.
        Row(Modifier.fillMaxWidth().clickable(onClickLabel = tr("Other page")) { scope.launch { pager.animateScrollToPage(1 - pager.currentPage) } }.padding(vertical = 10.dp),
            horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
            repeat(2) { i -> Box(Modifier.padding(horizontal = 4.dp).size(8.dp).clip(CircleShape).background(if (pager.currentPage == i) Accent else Line)) }
            Spacer(Modifier.width(12.dp))
            Text(if (pager.currentPage == 0) tr("Swipe for more  ›") else tr("‹  Swipe back to the remote"), color = Muted, style = MaterialTheme.typography.labelMedium)
        }
    }
}

@Composable
private fun Pill(label: String, onUp: () -> Unit, onDown: () -> Unit, up: ImageVector, down: ImageVector) {
    Column(Modifier.width(64.dp).clip(RoundedCornerShape(32.dp)).background(Panel2), horizontalAlignment = Alignment.CenterHorizontally) {
        Key(up, tr("{x} up", "x" to label), onUp, color = Color.Transparent)
        Text(label, color = Muted, fontWeight = FontWeight.Bold, fontSize = 12.sp)
        Key(down, tr("{x} down", "x" to label), onDown, color = Color.Transparent)
    }
}

@Composable
private fun TypeDialog(onDismiss: () -> Unit, onSend: (String) -> Unit) {
    var t by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss, containerColor = Panel,
        title = { Text(tr("Search on the TV")) },
        text = {
            OutlinedTextField(t, { t = it }, singleLine = true, placeholder = { Text(tr("Channel, show, team or movie")) },
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search), keyboardActions = KeyboardActions(onSearch = { if (t.isNotBlank()) onSend(t.trim()) }))
        },
        confirmButton = { TextButton(onClick = { onSend(t.trim()) }, enabled = t.isNotBlank()) { Text(tr("Search")) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(tr("Cancel")) } },
    )
}

/* ---------- Play on TV ---------- */

@Composable
private fun Channels(lineup: Lineup?, note: String, playing: String, now: Long, onPlay: (Chan) -> Unit, onOpen: () -> Unit, onRetry: () -> Unit, onFav: (Chan, Boolean) -> Unit, onOptions: (Chan) -> Unit) {
    if (lineup == null) { LineupWaiting(note, onOpen, onRetry); return }
    var q by rememberSaveable { mutableStateOf("") }
    var group by rememberSaveable { mutableStateOf("") }
    val list = remember(lineup, q, group) {
        val base = if (group.isBlank()) lineup.all else lineup.groups.firstOrNull { it.id == group }?.keys?.mapNotNull { lineup.byKey[it] } ?: lineup.all
        val t = q.trim().lowercase()
        if (t.isEmpty()) base else base.filter { it.name.lowercase().contains(t) || (it.now?.title?.lowercase()?.contains(t) == true) || it.number == t }
    }
    Column(Modifier.fillMaxSize()) {
        OutlinedTextField(
            value = q, onValueChange = { q = it }, singleLine = true,
            leadingIcon = { Icon(Icons.Rounded.Search, null) },
            trailingIcon = { if (q.isNotEmpty()) IconButton(onClick = { q = "" }) { Icon(Icons.Rounded.Close, tr("Clear")) } },
            placeholder = { Text(tr("Channel or programme")) },
            shape = RoundedCornerShape(28.dp),
            colors = OutlinedTextFieldDefaults.colors(unfocusedContainerColor = Panel, focusedContainerColor = Panel, unfocusedBorderColor = Line),
            modifier = Modifier.fillMaxWidth().padding(16.dp, 12.dp, 16.dp, 4.dp),
        )
        LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(vertical = 6.dp)) {
            item { GroupChip(tr("All"), group.isBlank()) { group = "" } }
            items(lineup.groups, key = { it.id }) { g -> GroupChip(g.name, group == g.id) { group = g.id } }
        }
        if (list.isEmpty()) Text(tr("Nothing here matches."), color = Muted, modifier = Modifier.padding(24.dp))
        LazyColumn(contentPadding = PaddingValues(bottom = 24.dp), modifier = Modifier.fillMaxSize()) {
            items(list, key = { it.k }) { c -> ChannelRow(c, c.k == playing, now, onFav = { onFav(c, !c.fav) }, onLong = { onOptions(c) }) { onPlay(c) } }
        }
    }
}

@Composable
fun GroupChip(label: String, on: Boolean, onClick: () -> Unit) {
    FilterChip(selected = on, onClick = onClick, label = { Text(label, maxLines = 1) },
        colors = FilterChipDefaults.filterChipColors(containerColor = Panel, labelColor = TextHi, selectedContainerColor = Accent, selectedLabelColor = OnAccent),
        border = FilterChipDefaults.filterChipBorder(enabled = true, selected = on, borderColor = Line))
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun ChannelRow(c: Chan, playing: Boolean, now: Long, onFav: () -> Unit, onLong: () -> Unit, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().combinedClickable(onClickLabel = tr("Play on the TV"), onLongClickLabel = tr("Channel options"), onLongClick = onLong, onClick = onClick).background(if (playing) Panel else Color.Transparent).padding(16.dp, 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Logo(c.logo, c.number, 44.dp)
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(c.name, fontWeight = FontWeight.SemiBold, color = if (playing) Accent else TextHi, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                if (c.dead) { Spacer(Modifier.width(8.dp)); NotPlayingTag() }
            }
            val p: Prog? = c.now
            if (p != null) {
                Text(p.title, color = Muted, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (p.end > p.start && now in p.start..p.end) {
                    Spacer(Modifier.height(4.dp))
                    LinearProgressIndicator(progress = { ((now - p.start).toFloat() / (p.end - p.start)).coerceIn(0f, 1f) }, color = Accent, trackColor = Panel2, modifier = Modifier.fillMaxWidth(0.6f).height(3.dp))
                }
            }
        }
        if (playing) Text(tr("On the TV"), color = Accent, style = MaterialTheme.typography.labelSmall)
        IconButton(onClick = onFav) {
            Icon(if (c.fav) Icons.Rounded.Star else Icons.Rounded.StarOutline, if (c.fav) tr("Remove from Favorites") else tr("Add to Favorites"), tint = if (c.fav) Accent else Muted)
        }
    }
}

/** A channel whose last tries on the TV failed while other channels play (issue #37): a quiet amber note, gone once it plays. */
@Composable
internal fun NotPlayingTag() {
    Text(tr("not playing lately"), color = Warn, style = MaterialTheme.typography.labelSmall, maxLines = 1)
}

/* ---------- typing on the phone into the TV ---------- */

/** The text boxes on the TV's screen right now (set-up, search, a rename): type them here.  Each change is
    sent a moment after you stop typing, sealed (it may be a password); Save sends a rename or name box. */
@Composable
private fun TypeOnTv(inputs: List<TvInput>, onType: (TvInput, String, Boolean) -> Unit, modifier: Modifier) {
    var shown by rememberSaveable { mutableStateOf(true) }
    Surface(color = Panel, shape = MaterialTheme.shapes.medium, modifier = modifier.fillMaxWidth()) {
        Column(Modifier.padding(14.dp, 10.dp)) {
            Row(Modifier.fillMaxWidth().clickable { shown = !shown }, verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Rounded.Keyboard, null, tint = Accent, modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(10.dp))
                Text(if (inputs.size == 1) tr("Type on your phone: {x}", "x" to inputs[0].label) else tr("Type on your phone"), fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                Icon(if (shown) Icons.Rounded.KeyboardArrowUp else Icons.Rounded.KeyboardArrowDown, if (shown) tr("Hide") else tr("Show"), tint = Muted)
            }
            if (shown) inputs.forEach { inp -> TvBox(inp, onType) }
        }
    }
}

@Composable
private fun TvBox(inp: TvInput, onType: (TvInput, String, Boolean) -> Unit) {
    // Starts from what the TV shows (a password never comes to the phone), then follows what is typed here.
    var t by remember(inp.id) { mutableStateOf(if (inp.secret) "" else inp.value) }
    var edited by remember(inp.id) { mutableStateOf(false) }
    var see by remember(inp.id) { mutableStateOf(false) }
    LaunchedEffect(inp.id, t) { if (edited) { delay(450); onType(inp, t, false) } }
    Column(Modifier.padding(top = 8.dp)) {
        OutlinedTextField(
            value = t, onValueChange = { t = it; edited = true }, singleLine = true,
            label = { Text(inp.label) },
            placeholder = { if (inp.secret && inp.filled) Text(tr("Filled in on the TV")) },
            visualTransformation = if (inp.secret && !see) PasswordVisualTransformation() else VisualTransformation.None,
            keyboardOptions = KeyboardOptions(
                keyboardType = when { inp.secret -> KeyboardType.Password; inp.type == "url" -> KeyboardType.Uri; else -> KeyboardType.Text },
                imeAction = if (inp.canSubmit) ImeAction.Done else ImeAction.Next,
            ),
            keyboardActions = KeyboardActions(onDone = { onType(inp, t, inp.canSubmit) }),
            trailingIcon = if (inp.secret) ({ IconButton(onClick = { see = !see }) { Icon(if (see) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility, if (see) tr("Hide") else tr("Show")) } }) else null,
            modifier = Modifier.fillMaxWidth(),
        )
        if (inp.canSubmit) Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
            TextButton(onClick = { onType(inp, t, true) }) { Text(tr("Save on the TV")) }
        }
    }
}
