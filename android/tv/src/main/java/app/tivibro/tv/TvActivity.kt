package app.tivibro.tv

import android.annotation.SuppressLint
import android.app.Activity
import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader

/**
 * TiviBro on an Android TV box: the TV app (app/, as assets under web/) in a full-screen WebView, the same page
 * webOS shows.  It is served from https://appassets.androidplatform.net/web/ (WebViewAssetLoader), so storage
 * works as on a web page.  The page talks to the network helper (HelperService) on 127.0.0.1 as on a TV, and to
 * this activity through window.TiviBroAndroid ([Bridge]).  The remote's buttons that the WebView doesn't pass on
 * as webOS's key codes are sent in as those codes ([KEYS]).
 */
class TvActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var box: BoxPlayer

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // On while TiviBro starts; then the page says (Bridge.keepAwake, app/js/awake.js).
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        web = WebView(this)
        // The WebView over the box's own player's picture (BoxPlayer puts its SurfaceView under it).
        val root = android.widget.FrameLayout(this)
        root.setBackgroundColor(android.graphics.Color.BLACK)
        root.addView(web)
        setContentView(root)
        box = BoxPlayer(this, root, web)
        hideBars()
        /* The TV app at https://appassets.androidplatform.net/web/..., from the APK's assets/web/.  A path handler is
           given the path after its prefix ("index.html"), and AssetsPathHandler opens that from the assets' root, so
           the web/ folder goes back on (the first build on a real box showed "Webpage not available"). */
        val files = WebViewAssetLoader.AssetsPathHandler(this)
        val assets = WebViewAssetLoader.Builder().addPathHandler("/web/") { path -> files.handle("web/$path") }.build()
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            /* The page is laid out for a 1920-wide screen (index.html's viewport, as on webOS).  WebView ignores a
               viewport's width unless told to use it: on a Shield (density 2) the page was 960 wide and drawn twice
               too big.  With it, the page's 1920 fill the screen whatever the box's density. */
            useWideViewPort = true
            loadWithOverviewMode = true
            // Text at the page's own sizes: no font boosting for "small" text and no system text zoom (the Shield's
            // drew every line about twice the size, running off the right edge).
            layoutAlgorithm = WebSettings.LayoutAlgorithm.NORMAL
            textZoom = 100
            // Providers' streams are often plain http while the page is https: let the player have them.
            mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
        }
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                assets.shouldInterceptRequest(request.url)
        }
        startUri = linkOf(intent)
        web.addJavascriptInterface(Bridge(this), "TiviBroAndroid")
        watchKeyboard()
        /* The page's 1920 CSS pixels across the screen: its viewport says initial-scale=1 (right on webOS), which on a
           box with density 2 and a 1920-pixel screen made the page twice the screen's width, only its left half shown.
           The scale from the screen's real width (resources.displayMetrics) wins over the page's. */
        web.setInitialScale(Math.max(1, Math.round(resources.displayMetrics.widthPixels * 100f / 1920f)))
        web.loadUrl("https://appassets.androidplatform.net/web/index.html")
    }

    /* A tivibro:// link (docs/LAUNCH-API.md) that started TiviBro waits for the page to ask (Bridge.launchUri); one
       that comes while it's open goes to the page's Launch at once. */
    @Volatile private var startUri = ""
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        linkOf(intent).takeIf { it.isNotEmpty() }?.let { open(it) }
    }
    // A tivibro:// link this was opened with; a reminder's takes its notification away (Reminders.clearNote).
    private fun linkOf(i: Intent?): String {
        val u = i?.data?.takeIf { it.scheme == "tivibro" } ?: return ""
        if (u.host == "reminder") Reminders.clearNote(this, u)
        return u.toString()
    }

    // Something to open, given to the page's Launch (app/js/launch.js) as a tivibro:// link.
    private fun open(uri: String) {
        web.evaluateJavascript("window.Launch&&Launch.handle(" + org.json.JSONObject.quote(uri) + ")", null)
    }

    // Full screen: no status or navigation bar over the TV app.
    @Suppress("DEPRECATION")
    private fun hideBars() {
        window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
    }

    /* The remote: buttons in KEYS go to the page as webOS's key codes (Back, the colour buttons, channel and media
       buttons), down and up.  The arrows, OK and the numbers reach the page by themselves. */
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        // The remote's Guide and DVR buttons open those screens, as the TV's Guide button does on a rooted LG TV.
        OPENS[event.keyCode]?.let { if (event.action == KeyEvent.ACTION_UP) open(it); return true }
        // The remote's search (microphone) button: say what to look for, and Search opens with it.
        if (event.keyCode == KeyEvent.KEYCODE_SEARCH) { if (event.action == KeyEvent.ACTION_UP) listen(); return true }
        val code = KEYS[event.keyCode] ?: return super.dispatchKeyEvent(event)
        if (event.action == KeyEvent.ACTION_DOWN || event.action == KeyEvent.ACTION_UP) {
            val type = if (event.action == KeyEvent.ACTION_DOWN) "keydown" else "keyup"
            web.evaluateJavascript(
                "(function(c,t){var e=new KeyboardEvent(t,{bubbles:true,cancelable:true});" +
                    "Object.defineProperty(e,'keyCode',{get:function(){return c}});Object.defineProperty(e,'which',{get:function(){return c}});" +
                    "(document.activeElement||document.body).dispatchEvent(e)})($code,'$type')", null)
        }
        return true
    }

    /* Voice search: the box's speech recogniser (Google's on most boxes) hears the words and Search opens with them
       (onActivityResult).  A box without one opens Search to type in. */
    private fun listen() {
        val ask = Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL, android.speech.RecognizerIntent.LANGUAGE_MODEL_WEB_SEARCH)
            .putExtra(android.speech.RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        try { @Suppress("DEPRECATION") startActivityForResult(ask, VOICE) } catch (e: Exception) { open("tivibro://search") }
    }

    @Deprecated("Activity's own result call, used for the speech recogniser (listen)")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        @Suppress("DEPRECATION") super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != VOICE || resultCode != RESULT_OK) return
        val words = data?.getStringArrayListExtra(android.speech.RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.trim().orEmpty()
        if (words.isNotEmpty()) open("tivibro://search?q=" + java.net.URLEncoder.encode(words, "UTF-8").replace("+", "%20"))
    }

    // On screen or not, for reminders (Reminders.fire stays quiet while TiviBro shows: the page asks itself).
    override fun onResume() { super.onResume(); shown = true }

    /* While TiviBro is on screen, the helper is held at the app's own importance (HelperService.onBind): bound
       without BIND_AUTO_CREATE, so the binding waits for the helper the page starts and follows it when it starts
       again; let go when TiviBro goes to the background, where the helper is a foreground service as before. */
    private val helperLink = object : android.content.ServiceConnection {
        override fun onServiceConnected(name: android.content.ComponentName?, service: android.os.IBinder?) {}
        override fun onServiceDisconnected(name: android.content.ComponentName?) {}
    }
    private var helperBound = false
    /** Whether TiviBro's window has the focus: it loses it while the box's own screensaver (Daydream) covers it. */
    @Volatile var focused = true
    override fun onWindowFocusChanged(hasFocus: Boolean) { super.onWindowFocusChanged(hasFocus); focused = hasFocus }

    override fun onStart() {
        super.onStart()
        helperBound = try { bindService(Intent(this, HelperService::class.java), helperLink, Context.BIND_IMPORTANT) } catch (e: Exception) { false }
    }
    override fun onStop() {
        if (helperBound) { try { unbindService(helperLink) } catch (e: Exception) {}; helperBound = false }
        super.onStop()
    }
    override fun onPause() { shown = false; super.onPause() }

    override fun onDestroy() {
        box.stop(); box.tilesStop()
        web.destroy()
        super.onDestroy()
    }

    /** What the page can ask of the app (window.TiviBroAndroid).  Called on the WebView's own thread. */
    /* Tells the page when the box's keyboard goes away (Back on the keyboard, or its Done), so the search box lets go
       of focus: a text box that keeps focus with no keyboard up gives the next OK to the keyboard, which then types
       its first key.  Android 11 and newer (the keyboard's insets); older boxes just don't get the event. */
    private fun watchKeyboard() {
        if (android.os.Build.VERSION.SDK_INT < 30) return
        var up = false
        web.viewTreeObserver.addOnGlobalLayoutListener {
            val now = web.rootWindowInsets?.isVisible(android.view.WindowInsets.Type.ime()) ?: false
            if (up && !now) web.evaluateJavascript("window.dispatchEvent(new Event('tivibro-keyboard-gone'))", null)
            up = now
        }
    }

    // The keyboard for the page's focused text box (Bridge.keyboard).
    fun showKeyboard() {
        // No web.requestFocus() here: on a Shield it moved the page's focus off the search box.
        (getSystemService(INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager).showSoftInput(web, 0)
    }

    class Bridge(private val activity: TvActivity) {
        private val app: Context = activity.applicationContext

        /** Starts the helper if it isn't running (a ready file left by one that ended is thrown away first). */
        @JavascriptInterface fun startHelper() {
            if (!helperAlive()) HelperService.readyFile(app).delete()
            app.startService(Intent(app, HelperService::class.java))
        }

        /** The helper's { port, ctl, key, node } as JSON once it listens, or "" until then. */
        @JavascriptInterface fun helperInfo(): String {
            val f = HelperService.readyFile(app)
            return if (f.exists()) f.readText() else ""
        }

        /** The box, for reports and Settings (app/js/platform.js): maker, model, Android version and memory. */
        @JavascriptInterface fun device(): String {
            val mem = ActivityManager.MemoryInfo().also { (app.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).getMemoryInfo(it) }
            return org.json.JSONObject()
                .put("manufacturer", android.os.Build.MANUFACTURER).put("model", android.os.Build.MODEL)
                .put("android", android.os.Build.VERSION.RELEASE).put("sdk", android.os.Build.VERSION.SDK_INT)
                .put("memMB", mem.totalMem / 1048576).toString()
        }

        /** Updates, the Android app's way (TvApp, app/js/update.js): start a check, where it is, install. */
        @JavascriptInterface fun checkUpdate() { TvHooks.app?.checkUpdate(app) }
        @JavascriptInterface fun updateState(): String = TvHooks.app?.updateState(app) ?: "{\"state\":\"store\"}"
        @JavascriptInterface fun installUpdate() { TvHooks.app?.installUpdate(activity) }

        /** The page's reminders (app/js/remind.js), as alarms that work while TiviBro is away (Reminders). */
        @JavascriptInterface fun setReminders(json: String) {
            Reminders.set(app, json)
            // Android 13 and later ask before an app shows notifications: once, when there's a reminder to show.
            if (android.os.Build.VERSION.SDK_INT >= 33 && json.contains("\"k\"") &&
                app.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED)
                activity.runOnUiThread { activity.requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 7) }
        }

        /** The screen kept on while something plays or TiviBro is in use, else let go so the box's own screensaver
            can start (app/js/awake.js decides, as it answers webOS's screensaver question). */
        @JavascriptInterface fun keepAwake(on: Boolean) {
            activity.runOnUiThread {
                if (on) activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            }
        }

        /** A button from the phone app (app/js/phone.js): wakes the box as a remote press would, which ends its own
            screensaver (a wake lock that wakes the screen, let go at once).  True when TiviBro was covered (the
            screensaver showed), so the page uses that press up, as the remote's first press is. */
        @JavascriptInterface fun wakeScreen(): Boolean {
            val covered = !activity.focused
            if (covered) runCatching {
                val pm = activity.getSystemService(Context.POWER_SERVICE) as android.os.PowerManager
                @Suppress("DEPRECATION")
                pm.newWakeLock(android.os.PowerManager.SCREEN_BRIGHT_WAKE_LOCK or android.os.PowerManager.ACQUIRE_CAUSES_WAKEUP or android.os.PowerManager.ON_AFTER_RELEASE, "tivibro:phone")
                    .acquire(1500)
            }
            return covered
        }

        /* The box's own player (BoxPlayer; app/js/boxvideo.js): on the main thread, as the player wants. */
        @JavascriptInterface fun boxOpen(url: String, opts: String) { activity.runOnUiThread { activity.box.open(url, opts) } }
        @JavascriptInterface fun boxPlay() { activity.runOnUiThread { activity.box.play() } }
        @JavascriptInterface fun boxPause() { activity.runOnUiThread { activity.box.pause() } }
        @JavascriptInterface fun boxSeek(sec: Double) { activity.runOnUiThread { activity.box.seek(sec) } }
        @JavascriptInterface fun boxRate(r: Double) { activity.runOnUiThread { activity.box.rate(r.toFloat()) } }
        @JavascriptInterface fun boxStop() { activity.runOnUiThread { activity.box.stop() } }
        @JavascriptInterface fun boxAudio(id: String) { activity.runOnUiThread { activity.box.audio(id) } }
        @JavascriptInterface fun boxText(id: String) { activity.runOnUiThread { activity.box.text(id) } }
        /* Multiview's other boxes as videos of their own (BoxPlayer tiles). */
        @JavascriptInterface fun boxTileOpen(id: String, url: String, opts: String) { activity.runOnUiThread { activity.box.tileOpen(id, url, opts) } }
        @JavascriptInterface fun boxTileRect(id: String, x: Double, y: Double, w: Double, h: Double, pageWidth: Double) { activity.runOnUiThread { activity.box.tileRect(id, x, y, w, h, pageWidth) } }
        @JavascriptInterface fun boxTileStop(id: String) { activity.runOnUiThread { activity.box.tileStop(id) } }
        @JavascriptInterface fun boxTileSound(id: String, on: Boolean) { activity.runOnUiThread { activity.box.tileSound(id, on) } }
        @JavascriptInterface fun boxSound(on: Boolean) { activity.runOnUiThread { activity.box.sound(on) } }
        @JavascriptInterface fun boxTileState(id: String): String = activity.box.tileState(id)
        @JavascriptInterface fun boxRect(x: Double, y: Double, w: Double, h: Double, pageWidth: Double) { activity.runOnUiThread { activity.box.rect(x, y, w, h, pageWidth) } }
        /** The sounds the box decodes or passes on to the receiver, as JSON (BoxPlayer.caps). */
        @JavascriptInterface fun boxCaps(): String = BoxPlayer.caps(activity)
        /** Where the box's player is, as JSON (BoxPlayer.snapshot). */
        @JavascriptInterface fun boxState(): String = activity.box.snapshot

        /** The tivibro:// link TiviBro was started with, once (app/js/platform.js launchUri); "" when none. */
        @JavascriptInterface fun launchUri(): String { val u = activity.startUri; activity.startUri = ""; return u }

        /** The app's version, for reports. */
        @JavascriptInterface fun version(): String =
            try { app.packageManager.getPackageInfo(app.packageName, 0).versionName ?: "" } catch (e: Exception) { "" }

        /** When the app was last installed or updated (ms): a session cut short then wasn't a crash (app/js/log.js). */
        @JavascriptInterface fun updatedAt(): Double =
            try { app.packageManager.getPackageInfo(app.packageName, 0).lastUpdateTime.toDouble() } catch (e: Exception) { 0.0 }

        /** Whether reminders may bring TiviBro forward: "Display over other apps" on for it (Reminders.fire). */
        @JavascriptInterface fun overlay(): Boolean = android.os.Build.VERSION.SDK_INT < 23 || android.provider.Settings.canDrawOverlays(app)

        /* The box's own page for that setting, for this app (Settings > Reminders on a box).  false when the box has
           no such page. */
        @JavascriptInterface fun askOverlay(): Boolean = try {
            activity.startActivity(android.content.Intent(android.provider.Settings.ACTION_MANAGE_OVERLAY_PERMISSION, android.net.Uri.parse("package:" + app.packageName)))
            true
        } catch (e: Exception) { false }

        /** Open TiviBro when the box turns on (Settings > Playback > The box's player): kept for BootReceiver. */
        @JavascriptInterface fun setBootOpen(on: Boolean) { BootReceiver.setOpen(app, on) }

        /** Brings up the box's keyboard for the page's focused text box (search.js: only when OK is pressed there). */
        @JavascriptInterface fun keyboard() { activity.runOnUiThread { activity.showKeyboard() } }

        /** Leaves TiviBro (the page's Exit). */
        @JavascriptInterface fun exit() { activity.runOnUiThread { activity.finish() } }

        // Is the helper's process (":helper") running now?
        private fun helperAlive(): Boolean {
            val am = app.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
            return am.runningAppProcesses?.any { it.processName == app.packageName + ":helper" } == true
        }
    }

    companion object {
        /** TiviBro is on screen (resumed). */
        @Volatile var shown = false

        /** startActivityForResult's number for voice search (listen). */
        const val VOICE = 7

        /** Remote buttons that open a screen: Guide the TV guide, DVR the recordings (launch.js actions). */
        val OPENS = mapOf(KeyEvent.KEYCODE_GUIDE to "tivibro://guide", KeyEvent.KEYCODE_DVR to "tivibro://view/recordings")

        /** Android key codes to the webOS key codes the TV app knows (app/js/util.js KEY, ui.js action). */
        val KEYS = mapOf(
            KeyEvent.KEYCODE_BACK to 461,
            KeyEvent.KEYCODE_PROG_RED to 403, KeyEvent.KEYCODE_PROG_GREEN to 404,
            KeyEvent.KEYCODE_PROG_YELLOW to 405, KeyEvent.KEYCODE_PROG_BLUE to 406,
            KeyEvent.KEYCODE_CHANNEL_UP to 33, KeyEvent.KEYCODE_CHANNEL_DOWN to 34,
            KeyEvent.KEYCODE_MEDIA_PLAY to 415, KeyEvent.KEYCODE_MEDIA_PAUSE to 19,
            KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE to 10252, KeyEvent.KEYCODE_MEDIA_STOP to 413,
            KeyEvent.KEYCODE_MEDIA_REWIND to 412, KeyEvent.KEYCODE_MEDIA_FAST_FORWARD to 417,
            KeyEvent.KEYCODE_MEDIA_RECORD to 416, KeyEvent.KEYCODE_INFO to 457, KeyEvent.KEYCODE_MENU to 457
        )
    }
}
