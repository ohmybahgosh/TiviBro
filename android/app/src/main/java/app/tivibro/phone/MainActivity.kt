/* The app's single activity: opens pairing links (tivibro://pair and https://tivibro.app/pair from the TV's
   QR code), catches the Dropbox sign-in's return (https://tivibro.app/dropbox, or tivibro://dropbox from that
   page's button) and shows the Dropbox folder picker, takes a provider's link shared to TiviBro (Share, then
   TiviBro), runs the code scanner, asks for the Bluetooth permission the first time Turn on is used (to wake the
   TV over Bluetooth, ble/BleWaker.kt), asks once to show reminders as notifications, starts the weekly backups and the reminders' sync, and moves between the screens (home, add a TV, type the code, one TV on any of its
   tabs, the editor on any of its pages, adding a shared playlist, backups and restore points, reminders). */
package app.tivibro.phone

import app.tivibro.phone.ui.Ink
import androidx.compose.ui.unit.dp
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.Box
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import android.net.Uri
import app.tivibro.phone.ble.BleWaker
import app.tivibro.phone.ui.AddScreen
import app.tivibro.phone.ui.BackupsScreen
import app.tivibro.phone.ui.ShareScreen
import app.tivibro.phone.ui.SetupScreen
import app.tivibro.phone.work.BackupWorker
import app.tivibro.phone.work.ReminderSyncWorker
import app.tivibro.phone.notify.PhoneReminders
import app.tivibro.phone.data.TvStore
import android.Manifest
import android.os.Build
import app.tivibro.phone.update.Updater
import app.tivibro.phone.ui.AppModel
import app.tivibro.phone.ui.CodeScreen
import app.tivibro.phone.ui.DropboxDialog
import app.tivibro.phone.ui.EditorScreen
import app.tivibro.phone.ui.OfflineEditorScreen
import app.tivibro.phone.ui.RecordingsScreen
import app.tivibro.phone.ui.RemindersScreen
import app.tivibro.phone.ui.HomeScreen
import app.tivibro.phone.ui.TbTheme
import app.tivibro.phone.ui.TvScreen
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private val model: AppModel by viewModels()
    private val link = MutableStateFlow<String?>(null)
    private val shared = MutableStateFlow<String?>(null)
    // Notifications for reminders: whatever the answer, Android's own settings decide from then on.
    private val askNotify = registerForActivityResult(ActivityResultContracts.RequestPermission()) { }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (toTvFace()) return
        I18n.init(this)            // the phone's language (Android starts the activity again when it changes)
        enableEdgeToEdge()
        handle(intent, fresh = savedInstanceState == null)
        runCatching { BackupWorker.schedule(this) }
        // Reminders on the phone: kept in step in the background, the alarms set, and (Android 13 and later) the
        // permission to notify asked for once, after a TV is paired.
        runCatching { ReminderSyncWorker.schedule(this); PhoneReminders.reschedule(this) }
        if (Build.VERSION.SDK_INT >= 33 && PhoneReminders.on(this) && !PhoneReminders.asked(this) && !PhoneReminders.allowed(this) && TvStore(this).load().isNotEmpty()) {
            PhoneReminders.markAsked(this)
            askNotify.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
        // A downloaded update left over from last time (installed, or cut short).
        if (savedInstanceState == null) Updater.cleanup(this)
        setContent { TbTheme { App(model, link, shared) } }
    }

    /* The box build opened as an app from a plain launch (discussion #453): Downloader's Open, and launchers that list
       ordinary apps, start the phone face (this activity, MAIN/LAUNCHER) instead of the TV's (TvActivity,
       LEANBACK_LAUNCHER), and a box showed "Open TiviBro on your TV".  On a TV, a plain launch goes to the TV face.
       Links (the pairing QR code, Dropbox's return) still open here.  Returns true when it sent the launch on. */
    private fun toTvFace(): Boolean {
        if (!BuildConfig.TV_FACE || intent?.action != Intent.ACTION_MAIN) return false
        val pm = packageManager
        val ui = getSystemService(android.content.Context.UI_MODE_SERVICE) as? android.app.UiModeManager
        val tv = ui?.currentModeType == android.content.res.Configuration.UI_MODE_TYPE_TELEVISION ||
            pm.hasSystemFeature(android.content.pm.PackageManager.FEATURE_LEANBACK) ||
            !pm.hasSystemFeature(android.content.pm.PackageManager.FEATURE_TOUCHSCREEN)
        if (!tv) return false
        return try {
            startActivity(Intent().setClassName(this, "app.tivibro.tv.TvActivity").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            finish()
            true
        } catch (e: Exception) { android.util.Log.w("TiviBro", "could not open the TV face", e); false }
    }

    override fun onStop() { super.onStop(); android.util.Log.i("TiviBroBack", "stopped, finishing=$isFinishing") }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handle(intent)
    }

    // Opened by the TV's QR code scanned with the camera (https://tivibro.app/pair#...), or the button on that page (tivibro://pair?...).
    // [fresh]: not the same intent again after Android recreated the activity (a Dropbox code works only once).
    private fun handle(i: Intent?, fresh: Boolean = true) {
        // A provider's link shared from an email, a message or a browser.
        if (i?.action == Intent.ACTION_SEND) { i.getStringExtra(Intent.EXTRA_TEXT)?.let { shared.value = it }; return }
        val d = i?.data ?: return
        if ((d.scheme == "tivibro" && d.host == "dropbox") || (d.scheme == "https" && d.host == "tivibro.app" && (d.path == "/dropbox" || d.path == "/dropbox/"))) {
            if (fresh) model.dropboxRedirect(d.toString())
            return
        }
        if ((d.scheme == "tivibro" && d.host == "pair") || (d.scheme == "https" && d.host == "tivibro.app" && d.path == "/pair")) link.value = d.toString()
    }
}

private fun enc(s: String) = Uri.encode(s)

@Composable
private fun App(model: AppModel, link: MutableStateFlow<String?>, shared: MutableStateFlow<String?>) {
    val nav = rememberNavController()
    val snack = remember { SnackbarHostState() }
    val ctx = LocalContext.current
    val tvs by model.tvs.collectAsStateWithLifecycle()
    val pairing by model.pairing.collectAsStateWithLifecycle()
    val found by model.found.collectAsStateWithLifecycle()
    val pending by link.collectAsStateWithLifecycle()
    val share by shared.collectAsStateWithLifecycle()
    val dropbox by model.dropbox.collectAsStateWithLifecycle()
    var shareText by remember { mutableStateOf("") }
    var tile by remember { mutableStateOf(model.tileTv) }
    val lifecycle = LocalLifecycleOwner.current.lifecycle

    LaunchedEffect(Unit) { model.messages.collect { snack.showSnackbar(it) } }
    // While the app is on screen, keep every TV's state fresh; nothing runs in the background.
    LaunchedEffect(lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            app.tivibro.phone.widget.SportsWidgetWorker.opened(ctx.applicationContext)    // the Sports widget catches up too
            while (true) { model.refresh(); delay(15_000) }
        }
    }
    /* A pairing link from outside the app (the TV's QR code through the camera, or a web page's button): asked first,
       with the TV's name and address, since any web page could open such a link.  Only TVs on the home network. */
    var askPair by remember { mutableStateOf<app.tivibro.phone.proto.PairLink?>(null) }
    LaunchedEffect(pending) {
        pending?.let { t ->
            link.value = null
            val l = app.tivibro.phone.proto.PairLink.parse(t)
            when {
                l == null -> model.pairWithLink(t)                       // says it isn't a pairing code
                !app.tivibro.phone.proto.PairLink.onHomeNetwork(l.host) -> model.say(tr("That pairing link points outside your home network, so it was ignored.  Pair from the TV's own code."))
                else -> askPair = l
            }
        }
    }
    askPair?.let { l ->
        androidx.compose.material3.AlertDialog(
            onDismissRequest = { askPair = null },
            title = { Text(tr("Pair with this TV?")) },
            text = { Text(tr("{x} at {y}.  Only pair with a TV that's showing its pairing code right now.", "x" to l.name.ifBlank { tr("A TV") }, "y" to l.host)) },
            confirmButton = { androidx.compose.material3.TextButton(onClick = { askPair = null; model.pairScanned(l) }) { Text(tr("Pair")) } },
            dismissButton = { androidx.compose.material3.TextButton(onClick = { askPair = null }) { Text(tr("Cancel")) } },
        )
    }
    // A scanned code being paired, or why it couldn't be: over whatever screen the scan was started from.
    if (pairing.scanned && (pairing.busy || pairing.error != null)) {
        androidx.compose.material3.AlertDialog(
            onDismissRequest = { if (!pairing.busy) model.resetPairing() },
            title = { Text(if (pairing.busy) tr("Pairing…") else tr("Couldn't pair with the TV")) },
            text = { if (pairing.busy) androidx.compose.material3.LinearProgressIndicator() else Text(pairing.error.orEmpty()) },
            confirmButton = { if (!pairing.busy) androidx.compose.material3.TextButton(onClick = { model.resetPairing() }) { Text("OK") } },
        )
    }
    LaunchedEffect(share) { share?.let { shareText = it; shared.value = null; nav.navigate("share") } }
    LaunchedEffect(pairing.done) {
        val done = pairing.done
        if (done != null) {
            nav.popBackStack("home", inclusive = false)
            // A TV still on TiviBro's first screen (no playlist): set it up next (SetupScreen.kt).
            if (pairing.setup) nav.navigate("setup/${done.id}")
            model.resetPairing()
        }
    }

    // One TV's screen on a tab (and, for Settings, a section), its other screens, and the editor on a page.
    fun tvAt(id: String, tab: String, sec: String = "") = "tv/$id?tab=${enc(tab)}&sec=${enc(sec)}"
    fun go(id: String, where: String, page: String = "") {
        when (where) {
            "reminders" -> nav.navigate("reminders/$id")
            "recordings" -> nav.navigate("recordings/$id")
            "backups" -> nav.navigate("backups/$id")
            "editor" -> nav.navigate("editor/$id?page=${enc(page)}")
            "media" -> nav.navigate(tvAt(id, "Settings", "media"))
            "settings" -> nav.navigate(tvAt(id, "Settings"))
        }
    }

    // Turn on: the first time, with a TV that can be woken over Bluetooth, Android 12 and later ask for the
    // Nearby devices permission; the TV is woken whatever the answer (Wake-on-LAN alone without it).
    var wakeAfterAsk by rememberSaveable { mutableStateOf<String?>(null) }
    val askBle = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { _ ->
        wakeAfterAsk?.let { model.wake(it) }
        wakeAfterAsk = null
    }
    fun turnOn(id: String) {
        val tv = model.tv(id)
        if (tv != null && tv.bt.isNotBlank() && BleWaker.shouldAsk(ctx)) {
            BleWaker.markAsked(ctx)
            wakeAfterAsk = id
            askBle.launch(BleWaker.missing(ctx))
        } else model.wake(id)
    }

    fun scan() {
        val opts = GmsBarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).enableAutoZoom().build()
        GmsBarcodeScanning.getClient(ctx, opts).startScan()
            .addOnSuccessListener { b -> model.pairWithLink(b.rawValue) }
            .addOnFailureListener { model.say(tr("The code scanner isn't available on this phone.  Pick the TV from the list and type the code instead.")) }
    }

    // Tablets, foldables and landscape: the app keeps a comfortable width in the middle instead of stretching.
    Box(Modifier.fillMaxSize().background(Ink), contentAlignment = Alignment.TopCenter) { Box(Modifier.fillMaxHeight().widthIn(max = 760.dp)) {
    NavHost(nav, startDestination = "home") {
        composable("home") {
            HomeScreen(
                tvs = tvs, snack = snack, tileTv = tile,
                onRefresh = { model.refresh().join() },
                onAdd = { nav.navigate("add") },
                onScan = { scan() },
                onFind = { nav.navigate("add") },
                onEditor = { id -> go(id, "editor") },
                onTab = { id, tab -> nav.navigate(tvAt(id, tab)) },
                onTabAt = { id, tab, sec -> nav.navigate(tvAt(id, tab, sec)) },
                onSearch = { id -> nav.navigate(tvAt(id, "Search")) },
                onReminders = { id -> go(id, "reminders") },
                onRecordings = { id -> go(id, "recordings") },
                onOpen = { model.openTiviBro(it) },
                onWake = { turnOn(it) },
                onOff = { model.turnOff(it) },
                onForget = { model.forget(it) },
                onAddress = { id, a -> model.setAddress(id, a) },
                onTile = { model.tileTv = it; tile = it; model.say(tr("The Quick Settings tile now opens TiviBro on this TV")) },
                onRepair = { nav.navigate("add") },
                onBackups = { id -> go(id, "backups") },
                onSetup = { id -> nav.navigate("setup/$id") },
                bleLog = { model.bleLog() },
                onBleListen = { model.bleListen(it) },
            )
        }
        composable("reminders/{id}") { e ->
            val id = e.arguments?.getString("id").orEmpty()
            val tv = model.tv(id)
            if (tv == null) { LaunchedEffect(Unit) { nav.popBackStack() }; return@composable }
            RemindersScreen(model, id, tv.name, snack, onBack = { nav.popBackStack() })
        }
        composable("recordings/{id}") { e ->
            val id = e.arguments?.getString("id").orEmpty()
            val tv = model.tv(id)
            if (tv == null) { LaunchedEffect(Unit) { nav.popBackStack() }; return@composable }
            RecordingsScreen(model, id, tv.name, snack, onBack = { nav.popBackStack() })
        }
        composable("share") {
            ShareScreen(model, shareText, tvs, onBack = { nav.popBackStack() }, onPair = { nav.navigate("add") })
        }
        composable("setup/{id}") { e ->
            val id = e.arguments?.getString("id").orEmpty()
            SetupScreen(model, id, tvs, snack, onBack = { nav.popBackStack() }, onDone = { nav.popBackStack("home", inclusive = false) })
        }
        composable("backups/{id}") { e ->
            val id = e.arguments?.getString("id").orEmpty()
            BackupsScreen(model, id, tvs, snack, onBack = { nav.popBackStack() }, onEditOffline = { b, pid -> nav.navigate("offline/${enc(id)}/${enc(b.file.name)}/${enc(pid)}") })
        }
        // A backup's channels in the web editor, on the phone, without the TV (OfflineEditorScreen.kt).
        composable("offline/{id}/{file}/{pid}") { e ->
            val id = e.arguments?.getString("id").orEmpty()
            val file = e.arguments?.getString("file").orEmpty()
            val pid = e.arguments?.getString("pid").orEmpty()
            val b = model.backups.list(id).firstOrNull { it.file.name == file }
            if (b == null) { LaunchedEffect(Unit) { nav.popBackStack() }; return@composable }
            val scope = rememberCoroutineScope()
            OfflineEditorScreen(
                title = model.backupName(b), tvId = id,
                copy = { model.offlineCopy(b, pid) }, extras = { model.offlineExtras(b, pid) },
                onKeep = { saved, label -> scope.launch { runCatching { model.keepEdited(b, pid, saved, label) }.onSuccess { model.say(tr("Kept as a new backup.  Restore it on the TV from Backups.")) }.onFailure { model.say(it.message ?: tr("Couldn't keep it")) } } },
                onBack = { nav.popBackStack() },
            )
        }
        composable("add") {
            AddScreen(
                found = found, snack = snack,
                onBack = { nav.popBackStack() },
                onScan = { scan() },
                onSearch = { model.discover() },
                onPick = { host, port, id, name -> model.resetPairing(); nav.navigate("code?host=${enc(host)}&port=$port&id=${enc(id ?: "")}&name=${enc(name)}") },
                hello = { h, p -> model.helloAt(h, p).let { it.id to it.name } },
            )
        }
        composable(
            "code?host={host}&port={port}&id={id}&name={name}",
            arguments = listOf(
                navArgument("host") { type = NavType.StringType; defaultValue = "" },
                navArgument("port") { type = NavType.IntType; defaultValue = 47810 },
                navArgument("id") { type = NavType.StringType; defaultValue = "" },
                navArgument("name") { type = NavType.StringType; defaultValue = "TV" },
            ),
        ) { e ->
            val a = e.arguments
            val host = a?.getString("host").orEmpty()
            val port = a?.getInt("port") ?: 47810
            val id = a?.getString("id").orEmpty().ifBlank { null }
            CodeScreen(
                name = a?.getString("name") ?: "TV", busy = pairing.busy, error = pairing.error,
                onBack = { nav.popBackStack() },
                onPair = { code -> model.pair(host, port, code, id) },
            )
        }
        composable(
            "tv/{id}?tab={tab}&sec={sec}",
            arguments = listOf(
                navArgument("tab") { type = NavType.StringType; defaultValue = "Remote" },
                navArgument("sec") { type = NavType.StringType; defaultValue = "" },
            ),
        ) { e ->
            val id = e.arguments?.getString("id").orEmpty()
            val startTab = e.arguments?.getString("tab").orEmpty().ifBlank { "Remote" }
            val startSec = e.arguments?.getString("sec").orEmpty().ifBlank { null }
            val tv = model.tv(id)
            if (tv == null) { LaunchedEffect(Unit) { nav.popBackStack() }; return@composable }
            val now by model.nowState.collectAsStateWithLifecycle()
            val lineup by model.lineup.collectAsStateWithLifecycle()
            val note by model.lineupNote.collectAsStateWithLifecycle()
            val vol by model.volume.collectAsStateWithLifecycle()
            // What the TV shows, followed while this screen is on screen.
            LaunchedEffect(id, lifecycle) { lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) { model.watchState(id) } }
            TvScreen(
                model = model, id = id,
                name = tv.name, state = now, lineup = lineup, lineupNote = note, volume = vol, snack = snack,
                onBack = { nav.popBackStack() },
                onKey = { model.key(id, it) }, onAction = { model.action(id, it) }, onText = { model.text(id, it) },
                onVolume = { model.volume(id, it) },
                onPlay = { c -> model.playOnTv(id, c.k, c.name) },
                onOpen = { model.openTiviBro(id) },
                onLoadLineup = { force -> model.loadLineup(id, force) },
                onFav = { c, on -> model.favorite(id, c.k, on) },
                onType = { inp, value, submit -> model.typeInto(id, inp.id, value, submit) },
                startTab = startTab, startSec = startSec,
                onGo = { where, page -> go(id, where, page) },
                onPowerOff = { model.turnOff(id) },
            )
        }
        composable(
            "editor/{id}?page={page}",
            arguments = listOf(navArgument("page") { type = NavType.StringType; defaultValue = "" }),
        ) { e ->
            val id = e.arguments?.getString("id").orEmpty()
            val page = e.arguments?.getString("page").orEmpty()
            val tv = model.tv(id)
            if (tv == null) { LaunchedEffect(Unit) { nav.popBackStack() }; return@composable }
            /* Leaving the editor: the phone's reminder notifications follow the TV's list again at once, as a watchlist
               word removed there takes the reminders it set with it (else they waited for the next sync). */
            DisposableEffect(id) { onDispose { model.remindersSoon(id) } }
            EditorScreen(name = tv.name, host = tv.host, load = { progress -> model.editorUrl(id, progress) }, onBack = { nav.popBackStack() }, say = { model.say(it) },
                keeper = remember(id) { model.editorKeeper(id) }, page = page,
                // The editor's My media, Backups, Reminders or Settings: close the editor and open the phone's own screen.
                onOpen = { where -> if (nav.currentBackStackEntry?.id == e.id) { nav.popBackStack(); go(id, where) } })
        }
    }
    } }

    // A Dropbox sign-in under way (started in Settings > My media > Add media): over whatever screen is open,
    // since Android may have recreated the app while the browser was open.  Added: show that TV's My media.
    dropbox?.let { step ->
        DropboxDialog(model, step) { added ->
            if (added && nav.currentDestination?.route?.startsWith("tv/") != true && model.tv(step.tv) != null) nav.navigate(tvAt(step.tv, "Settings", "media"))
        }
    }
}
