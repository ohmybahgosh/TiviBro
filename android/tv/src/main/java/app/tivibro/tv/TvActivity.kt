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
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject

/**
 * TiviBro on an Android TV box: the TV app (app/, as assets under web/) in a full-screen WebView, the same page
 * webOS shows.  It is served from https://appassets.androidplatform.net/web/ (WebViewAssetLoader), so storage
 * works as on a web page.  The page talks to the network helper (HelperService) on 127.0.0.1 as on a TV, and to
 * this activity through window.TiviBroAndroid ([Bridge]).  The remote's buttons that the WebView doesn't pass on
 * as webOS's key codes are sent in as those codes ([KEYS]).
 */
class TvActivity : Activity() {
    lateinit var web: WebView
        private set
    private lateinit var box: BoxPlayer
    private lateinit var root: android.widget.FrameLayout

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        openedAt = android.os.SystemClock.elapsedRealtime()
        super.onCreate(savedInstanceState)
        /* The helper first: it starts in a process of its own while this one makes the WebView and the page loads its
           scripts.  Asked for by the page alone, it began only after all that, and the channels waited for both.  When
           Android refuses (it can, for an app it doesn't count as open yet), the page asks again. */
        try { HelperService.begin(applicationContext) } catch (e: Exception) { android.util.Log.w("TiviBroHelper", "not started with the app", e) }
        // On while TiviBro starts; then the page says (Bridge.keepAwake, app/js/awake.js).
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        /* A test build (a version with "-dev"): its page can be inspected over adb (chrome://inspect), as a debug build's
           can.  Releases never. */
        if (runCatching { packageManager.getPackageInfo(packageName, 0).versionName.orEmpty() }.getOrDefault("").contains("-dev")) WebView.setWebContentsDebuggingEnabled(true)
        web = WebView(this)
        /* Black from the start, as BoxPlayer.stop leaves it: a WebView's own background is white, and the first channel
           after a fresh launch (BoxPlayer.open adding the picture's SurfaceView under it) could flash that white for a
           frame before the page drew again. */
        web.setBackgroundColor(android.graphics.Color.BLACK)
        /* No scroll bars or overscroll glow: the page never scrolls (html and body are 1920x1080, overflow hidden), but
           at launch, before the page's 1920 width is scaled to the screen, the WebView saw content wider and taller
           than itself and flashed its own white scroll bars at the right and bottom (onn 4K Pro). */
        web.isVerticalScrollBarEnabled = false
        web.isHorizontalScrollBarEnabled = false
        web.overScrollMode = android.view.View.OVER_SCROLL_NEVER
        // The WebView over the box's own player's picture (BoxPlayer puts its SurfaceView under it).
        val root = android.widget.FrameLayout(this)
        root.setBackgroundColor(android.graphics.Color.BLACK)
        root.addView(web)
        setContentView(root)
        box = BoxPlayer(this, root, web)
        // A remote connected or gone: the page looks again at which buttons there are (Remotes, keymap.js).
        unwatchRemotes = Remotes.watch(this) { web.post { web.evaluateJavascript("window.dispatchEvent(new CustomEvent('tivibro-remotes'))", null) } }
        root.addOnLayoutChangeListener { _, l, t, r, b, ol, ot, orr, ob -> if (r - l != orr - ol || b - t != ob - ot) sized(r - l, b - t) }
        this.root = root
        hideBars()
        /* The TV app at https://appassets.androidplatform.net/web/..., from the APK's assets/web/.  A path handler is
           given the path after its prefix ("index.html"), and AssetsPathHandler opens that from the assets' root, so
           the web/ folder goes back on (the first build on a real box showed "Webpage not available"). */
        val files = WebViewAssetLoader.AssetsPathHandler(this)
        val assets = WebViewAssetLoader.Builder().addPathHandler("/web/") { path -> files.handle("web/$path") }
            .addPathHandler("/kept/") { name -> kept(name) }.build()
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
        /* DRM: a WebView refuses Widevine/PlayReady (EME's requestMediaKeySystemAccess fails with "Key system access
           denied") unless the app grants RESOURCE_PROTECTED_MEDIA_ID.  Grant that one resource, and only to the app's
           own page (appassets); deny everything else (camera, microphone...). */
        web.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                val ours = request.origin?.host == "appassets.androidplatform.net"
                val want = request.resources.filter { it == PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID }
                if (ours && want.isNotEmpty()) request.grant(want.toTypedArray()) else request.deny()
            }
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

    // When this screen was opened (elapsedRealtime), for the page's start time in the log (Bridge.sinceOpen).
    @Volatile private var openedAt = 0L

    /* A channel list the helper kept from its last load (service/kv.js: helper-data/kv/kv/playlist~<id>.json), read here so
       the page shows it while the helper still starts (app/js/platform.js keptList).  Only those files, and only for the
       page: the asset loader answers inside this WebView, and without CORS headers other sites can't read it (the list
       holds stream addresses).  The helper swaps a new list in whole, so half a file is never read. */
    private fun kept(name: String): WebResourceResponse = try {
        require(Regex("playlist~[A-Za-z0-9_~-]{1,80}\\.json").matches(name))
        WebResourceResponse("application/json", "utf-8", java.io.File(HelperService.dataDir(this), "kv/kv/$name").inputStream().buffered(65536))
    } catch (e: Exception) {
        WebResourceResponse("application/json", "utf-8", 404, "Not Found", emptyMap<String, String>(), java.io.ByteArrayInputStream(ByteArray(0)))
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
    private var unwatchRemotes: (() -> Unit)? = null

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        // The remote's Guide and DVR buttons open those screens, as the TV's Guide button does on a rooted LG TV.
        OPENS[event.keyCode]?.let { if (event.action == KeyEvent.ACTION_UP) open(it); return true }
        // The remote's search (microphone) button: say what to look for, and Search opens with it.
        if (event.keyCode == KeyEvent.KEYCODE_SEARCH) { if (event.action == KeyEvent.ACTION_UP) listen(); return true }
        val code = KEYS[event.keyCode] ?: return super.dispatchKeyEvent(event)
        if (event.action == KeyEvent.ACTION_DOWN || event.action == KeyEvent.ACTION_UP) {
            val type = if (event.action == KeyEvent.ACTION_DOWN) "keydown" else "keyup"
            // A held button's repeats say so (ui.js: a colour button held where it has no hold presses once).
            val rep = event.action == KeyEvent.ACTION_DOWN && event.repeatCount > 0
            web.evaluateJavascript(
                "(function(c,t,r){var e=new KeyboardEvent(t,{bubbles:true,cancelable:true,repeat:r});" +
                    "Object.defineProperty(e,'keyCode',{get:function(){return c}});Object.defineProperty(e,'which',{get:function(){return c}});" +
                    "(document.activeElement||document.body).dispatchEvent(e)})($code,'$type',$rep)", null)
        }
        return true
    }

    /* Voice search: the box's speech recogniser (Google's on most boxes) hears the words and Search opens with them
       (onActivityResult).  A box without one opens Search to type in. */
    fun listen() {
        val ask = Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL, android.speech.RecognizerIntent.LANGUAGE_MODEL_WEB_SEARCH)
            .putExtra(android.speech.RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        try { @Suppress("DEPRECATION") startActivityForResult(ask, VOICE) } catch (e: Exception) { open("tivibro://search") }
    }

    /* A file from the box's storage or a USB stick, with the box's own file picker (Settings > Playlists and accounts >
       Add a playlist file from the box): copied into the app's cache (picked/), where the helper reads it
       (service/live.js picked), and the page told (the tivibro-picked event: { path, name } or { error }).  Boxes
       without Android's picker may have a file manager that answers GET_CONTENT; with neither, error is "none". */
    fun pickFile() {
        val open = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
        val get = Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
        // Android TV's stand-ins for the picker only say it isn't there (seen on the onn 4K Pro): they don't count.
        fun real(i: Intent) = packageManager.queryIntentActivities(i, 0).filter { !it.activityInfo.packageName.contains("frameworkpackagestubs") }
        val ask = listOf(open, get).map { it to real(it) }.firstOrNull { it.second.isNotEmpty() }
        if (ask == null) { picked(JSONObject().put("error", "none")); return }
        val (i, who) = ask
        // One that answers: straight to it; several (a file manager beside Android's): the box asks which.
        val go = if (who.size == 1) i.setClassName(who[0].activityInfo.packageName, who[0].activityInfo.name) else Intent.createChooser(i, null).putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS,
            packageManager.queryIntentActivities(i, 0).filter { it.activityInfo.packageName.contains("frameworkpackagestubs") }.map { android.content.ComponentName(it.activityInfo.packageName, it.activityInfo.name) }.toTypedArray())
        try { @Suppress("DEPRECATION") startActivityForResult(go, PICK) } catch (e: Exception) { picked(JSONObject().put("error", "none")) }
    }
    // The picked file copied in the background (at most 40 MB, as a playlist file), then the page told.
    private fun copyPicked(uri: android.net.Uri) {
        Thread {
            val out = JSONObject()
            try {
                val name = contentResolver.query(uri, arrayOf(android.provider.OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c -> if (c.moveToFirst()) c.getString(0) else null } ?: "playlist.m3u"
                val dir = java.io.File(cacheDir, "picked").apply { mkdirs(); listFiles()?.forEach { it.delete() } }
                val to = java.io.File(dir, java.util.UUID.randomUUID().toString() + ".m3u")
                var n = 0L
                contentResolver.openInputStream(uri)?.use { input -> to.outputStream().use { o ->
                    val buf = ByteArray(65536)
                    while (true) { val r = input.read(buf); if (r < 0) break; n += r; if (n > 40L * 1024 * 1024) break; o.write(buf, 0, r) }
                } } ?: throw java.io.IOException("unreadable")
                if (n > 40L * 1024 * 1024) { to.delete(); out.put("error", "big") } else out.put("path", to.absolutePath).put("name", name)
            } catch (e: Exception) { out.put("error", "read") }
            runOnUiThread { picked(out) }
        }.start()
    }
    private fun picked(o: JSONObject) { web.evaluateJavascript("window.dispatchEvent(new CustomEvent('tivibro-picked',{detail:$o}))", null) }

    @Deprecated("Activity's own result call, used for the speech recogniser (listen) and the file picker (pickFile)")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        @Suppress("DEPRECATION") super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == PICK) { data?.data?.takeIf { resultCode == RESULT_OK }?.let { copyPicked(it) } ?: picked(JSONObject().put("error", "cancel")); return }
        if (requestCode != VOICE || resultCode != RESULT_OK) return
        val words = data?.getStringArrayListExtra(android.speech.RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.trim().orEmpty()
        // The screen that asked takes the words (Platform.heard: the Plex or Jellyfin search box), else Search opens with them.
        if (words.isNotEmpty()) web.evaluateJavascript("(window.Platform&&Platform.heard&&Platform.heard(" + JSONObject.quote(words) + "))||(window.Launch&&Launch.handle(" +
            JSONObject.quote("tivibro://search?q=" + java.net.URLEncoder.encode(words, "UTF-8").replace("+", "%20")) + "))", null)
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
        unwatchRemotes?.invoke()
        box.stop(); box.tilesStop()
        web.destroy()
        super.onDestroy()
    }

    /* ---------- Picture in picture ----------
       The picture keeps playing in a small window over the box's home screen and other apps: Home while a channel or
       a video plays full screen (when the page allows it, [pipReady]), or Options > Picture in picture ([pip]).  The
       page is laid out 1920 wide for the whole screen, so in the small window the WebView keeps the screen's size and
       is drawn smaller (scaleX/scaleY from its top left corner), and the box's own player is placed again (BoxPlayer.refit).
       The page is told (the tivibro-pip event) so it hides everything but the picture.  Boxes without picture in picture
       (most Fire TV models) say so through [pipCan]. */
    /** Full screen playback is on, so Home may shrink it into picture in picture (Bridge.pipReady). */
    @Volatile var pipOk = false
    // The window's size outside picture in picture: what the WebView keeps while the window is small.
    private var fullW = 0
    private var fullH = 0
    // Does this box do picture in picture at all?
    fun pipCan(): Boolean = android.os.Build.VERSION.SDK_INT >= 26 && packageManager.hasSystemFeature(android.content.pm.PackageManager.FEATURE_PICTURE_IN_PICTURE)
    // The small window's shape: the screen's (the page draws the picture inside it as on the full screen).
    private fun pipParams(): android.app.PictureInPictureParams {
        val w = if (fullW > 0) fullW else resources.displayMetrics.widthPixels
        val h = if (fullH > 0) fullH else resources.displayMetrics.heightPixels
        val b = android.app.PictureInPictureParams.Builder().setAspectRatio(android.util.Rational(w, h))
        // Android 12 and newer shrink it themselves on Home, smoothly, while the page allows it.
        if (android.os.Build.VERSION.SDK_INT >= 31) b.setAutoEnterEnabled(pipOk && pipAuto && pipAutoAllowed)
        // What plays, named on the small window (Android 13 and newer show it; Google Play's TV review asks for it).
        if (android.os.Build.VERSION.SDK_INT >= 33 && pipTitle.isNotEmpty()) { b.setTitle(pipTitle); b.setSubtitle(pipSub) }
        return b.build()
    }
    /** The title and second line of what plays, for the small window (Bridge.pipInfo). */
    @Volatile var pipTitle = ""
    @Volatile var pipSub = ""
    fun pipInfo(title: String, sub: String) {
        if (title == pipTitle && sub == pipSub) return
        pipTitle = title.take(80); pipSub = sub.take(80)
        if (pipCan()) try { setPictureInPictureParams(pipParams()) } catch (e: Exception) {}
    }
    /* Whether Home may shrink the picture by itself.  Google Play's Android TV review allows picture in picture only on
       the viewer's own action, so the Play build (src/playtv's manifest marks it) only goes small through Options >
       Picture in picture; the GitHub build keeps the setting. */
    val pipAutoAllowed: Boolean by lazy {
        runCatching { packageManager.getApplicationInfo(packageName, android.content.pm.PackageManager.GET_META_DATA).metaData?.getBoolean("app.tivibro.store.play", false) != true }.getOrDefault(true)
    }
    /** Home shrinks the picture (the viewer's setting, Settings > Playback; the page passes it with pipReady). */
    @Volatile var pipAuto = true
    // The page says whether Home may shrink the picture now.
    fun pipReady(on: Boolean, auto: Boolean) {
        if (on == pipOk && auto == pipAuto) return
        pipOk = on; pipAuto = auto
        if (pipCan()) try { setPictureInPictureParams(pipParams()) } catch (e: Exception) {}
    }
    /** Into picture in picture now (Options > Picture in picture).  False when the box can't. */
    fun pip(): Boolean = pipCan() && try { enterPictureInPictureMode(pipParams()) } catch (e: Exception) { false }
    // Home on Android 8 to 11 (12 and newer shrink by themselves, see pipParams).
    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        if (android.os.Build.VERSION.SDK_INT < 31 && pipOk && pipAuto && pipAutoAllowed) pip()
    }
    override fun onPictureInPictureModeChanged(inPip: Boolean, newConfig: android.content.res.Configuration) {
        super.onPictureInPictureModeChanged(inPip, newConfig)
        sized(root.width, root.height)
    }
    // What the page was last told (tivibro-pip): said from sized, which every change goes through (on the Shield the
    // mode's own callback didn't come, the window's new size did).
    private var toldPip = false
    // The window changed size: the WebView at the full screen's size drawn to fit the small window, or back.
    private fun sized(w: Int, h: Int) {
        if (w <= 0 || h <= 0) return
        if (isInPictureInPictureMode != toldPip) {
            toldPip = isInPictureInPictureMode
            web.evaluateJavascript("window.dispatchEvent(new CustomEvent('tivibro-pip',{detail:$toldPip}))", null)
        }
        val small = isInPictureInPictureMode && fullW > 0 && fullH > 0
        if (!small) { fullW = w; fullH = h }
        web.pivotX = 0f; web.pivotY = 0f
        web.scaleX = if (small) w.toFloat() / fullW else 1f
        web.scaleY = if (small) h.toFloat() / fullH else 1f
        val want = if (small) android.widget.FrameLayout.LayoutParams(fullW, fullH) else android.widget.FrameLayout.LayoutParams(-1, -1)
        if (web.layoutParams?.width != want.width || web.layoutParams?.height != want.height) web.layoutParams = want
        web.post { box.refit() }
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
        @JavascriptInterface fun startHelper() { HelperService.begin(app) }

        /** This app can give the page a kept channel list by itself ([kept]). */
        @JavascriptInterface fun keptLists(): Boolean = true

        /** Milliseconds since TiviBro was opened (app/js/startup.js). */
        @JavascriptInterface fun sinceOpen(): Double = (android.os.SystemClock.elapsedRealtime() - activity.openedAt).toDouble()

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
        @JavascriptInterface fun checkUpdate() { TvHooks.app?.checkUpdate(app, "") }
        // The update channel picked in Settings > System (platform.js updates.check).
        @JavascriptInterface fun checkUpdateOn(channel: String) { TvHooks.app?.checkUpdate(app, channel) }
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
        @JavascriptInterface fun boxVolume(v: Double) { activity.runOnUiThread { activity.box.volume(v.toFloat()) } }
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
        /** Listen on the phone (ListenTap): on starts waiting for the phone and answers { port, token } as JSON; off
            lets it go and the box's sound comes back. */
        /** Is a phone listening now (ListenTap.on)?  caps.js sends Dolby through the converter meanwhile. */
        @JavascriptInterface fun listening(): Boolean = ListenTap.on
        @JavascriptInterface fun listen(on: Boolean): String = try {
            if (on) ListenTap.start().toString() else { ListenTap.stop(); "{}" }
        } catch (e: Exception) { org.json.JSONObject().put("error", e.message ?: e.javaClass.simpleName).toString() }
        /** Where the box's player is, as JSON (BoxPlayer.snapshot). */
        @JavascriptInterface fun boxState(): String = activity.box.snapshot

        /** The tivibro:// link TiviBro was started with, once (app/js/platform.js launchUri); "" when none. */
        @JavascriptInterface fun launchUri(): String { val u = activity.startUri; activity.startUri = ""; return u }

        /** The app's version, for reports. */
        @JavascriptInterface fun version(): String =
            try { app.packageManager.getPackageInfo(app.packageName, 0).versionName ?: "" } catch (e: Exception) { "" }

        /** When the app was last installed or updated (ms): a session cut short then wasn't a crash (app/js/log.js). */
        /** When TiviBro last opened Android's "Install unknown apps" page for an update (Android closes the app when
         *  it is turned on): app/js/log.js doesn't count that close as a crash. */
        @JavascriptInterface fun permAskedAt(): Double = UpdateMarks.permAskedAt(app).toDouble()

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

        /** Voice search from a key on the screen (Platform.listen): the same as the remote's mic button.  canListen: the box
            has a speech recogniser to ask. */
        @JavascriptInterface fun listen() { activity.runOnUiThread { activity.listen() } }
        @JavascriptInterface fun canListen(): Boolean = try {
            app.packageManager.queryIntentActivities(Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH), 0).isNotEmpty()
        } catch (e: Exception) { false }

        /** Picture in picture (TvActivity.pip): can the box, Home may shrink now (and the viewer allows it), shrink now. */
        @JavascriptInterface fun pipCan(): Boolean = activity.pipCan()
        @JavascriptInterface fun pipReady(on: Boolean, auto: Boolean) { activity.runOnUiThread { activity.pipReady(on, auto) } }
        /** Whether Home may shrink the picture in this build (TvActivity.pipAutoAllowed: not the Google Play build). */
        @JavascriptInterface fun pipAutoCan(): Boolean = activity.pipAutoAllowed
        /** What plays now, named on the small window (TvActivity.pipInfo). */
        @JavascriptInterface fun pipInfo(title: String?, sub: String?) { activity.runOnUiThread { activity.pipInfo(title.orEmpty(), sub.orEmpty()) } }
        @JavascriptInterface fun pip() { activity.runOnUiThread { if (!activity.pip()) activity.web.evaluateJavascript("window.dispatchEvent(new CustomEvent('tivibro-pip-failed'))", null) } }

        /** Options > Watch in another player: the stream (through the helper, so the playlist's User-Agent and headers
            still go with it) handed to a video player the viewer picks.  [posMs] where a movie was (MX Player, Just
            Player and others start there).  False when no other player is installed. */
        @JavascriptInterface fun openExternal(url: String, title: String, mime: String, posMs: Double): Boolean {
            val i = Intent(Intent.ACTION_VIEW).setDataAndType(android.net.Uri.parse(url), mime.ifBlank { "video/*" })
                .putExtra("title", title).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_USER_ACTION)
            if (posMs > 0) i.putExtra("position", posMs.toInt())
            val others = app.packageManager.queryIntentActivities(i, 0).filter { it.activityInfo.packageName != app.packageName && !it.activityInfo.packageName.contains("frameworkpackagestubs") }
            if (others.isEmpty()) return false
            // The box's own chooser, without TiviBro in it: one installed player opens straight away.
            val go = if (others.size == 1) i.setPackage(others[0].activityInfo.packageName)
                else Intent.createChooser(i, title).putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS, arrayOf(activity.componentName)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            activity.runOnUiThread { try { activity.startActivity(go) } catch (e: Exception) { activity.web.evaluateJavascript("window.dispatchEvent(new CustomEvent('tivibro-external-failed'))", null) } }
            return true
        }

        /** The YouTube apps on the box (Trailers open in): every app that opens a youtube.com link, as JSON
            [{ id, title }], TiviBro left out.  Bolli YouTube (org.bolli.youtube) takes a plain link since its 0.1.406. */
        @JavascriptInterface fun youtubeApps(): String = try {
            val i = Intent(Intent.ACTION_VIEW, android.net.Uri.parse("https://www.youtube.com/watch?v=dQw4w9WgXcQ"))
            val pm = app.packageManager
            val seen = HashSet<String>(); val out = org.json.JSONArray()
            pm.queryIntentActivities(i, 0).forEach { r ->
                val id = r.activityInfo.packageName
                if (id != app.packageName && !id.contains("frameworkpackagestubs") && seen.add(id))
                    out.put(org.json.JSONObject().put("id", id).put("title", r.loadLabel(pm).toString()))
            }
            out.toString()
        } catch (e: Exception) { "[]" }

        /** Plays YouTube video [id] in app [pkg] (blank: the box's own choice for a YouTube link).  False when that app
            isn't there or won't take it, so the page can try the next one. */
        @JavascriptInterface fun openYouTube(id: String, pkg: String): Boolean {
            if (!Regex("^[A-Za-z0-9_-]{11}$").matches(id)) return false
            val i = Intent(Intent.ACTION_VIEW, android.net.Uri.parse("https://www.youtube.com/watch?v=" + id)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            if (pkg.isNotBlank()) i.setPackage(pkg)
            if (app.packageManager.queryIntentActivities(i, 0).none { it.activityInfo.packageName != app.packageName }) return false
            activity.runOnUiThread { try { activity.startActivity(i) } catch (e: Exception) { android.util.Log.w("TiviBroTrailer", "openYouTube: $e") } }
            return true
        }

        /** A file from the box's own file picker (TvActivity.pickFile); the answer comes as the tivibro-picked event. */
        @JavascriptInterface fun pickFile() { activity.runOnUiThread { activity.pickFile() } }

        /** The remotes connected now and which of TiviBro's buttons each has (Remotes.snapshot). */
        @JavascriptInterface fun remotes(): String = try { Remotes.snapshot(app) } catch (e: Exception) { android.util.Log.w("TiviBroRemotes", "remotes: $e"); "{\"remotes\":[],\"error\":\"" + e.javaClass.simpleName + "\"}" }

        /** The box's own storage settings, where Android formats, ejects and sets up USB drives and SD cards (an app
            can't format a drive itself without root).  Android TV and Google TV open Storage; a box without that page
            (Fire TV) opens its Settings.  False when neither opens. */
        @JavascriptInterface fun openStorage(): Boolean {
            // Tried in turn (startActivity works from this thread too): no package query, so no <queries> needed.
            for (a in listOf(android.provider.Settings.ACTION_INTERNAL_STORAGE_SETTINGS, android.provider.Settings.ACTION_SETTINGS)) {
                try { activity.startActivity(Intent(a).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return true } catch (e: Exception) {}
            }
            return false
        }

        /** The box's home screen rows (HomeRows.kt): does the box have them, and what they show now (boxapp.js). */
        @JavascriptInterface fun homeCan(): Boolean = HomeRows.can(app)
        @JavascriptInterface fun setHomeRows(json: String) { HomeRows.set(app, json) }

        /** Leaves TiviBro (the page's Exit). */
        @JavascriptInterface fun exit() { activity.runOnUiThread { activity.finish() } }
    }

    companion object {
        /** TiviBro is on screen (resumed). */
        @Volatile var shown = false

        /** startActivityForResult's number for voice search (listen). */
        const val VOICE = 7
        /** startActivityForResult's number for the file picker (pickFile). */
        const val PICK = 8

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
            KeyEvent.KEYCODE_MEDIA_RECORD to 416, KeyEvent.KEYCODE_INFO to 457,
            /* OK too, down, repeats and up as the remote sends them, so a hold is timed the same way on every box
               (left to the WebView, the D-pad centre's own handling decided what the page saw of a held OK). */
            KeyEvent.KEYCODE_DPAD_CENTER to 13, KeyEvent.KEYCODE_ENTER to 13, KeyEvent.KEYCODE_NUMPAD_ENTER to 13,
            // Buttons LG remotes don't have: Menu (≡, Fire TV and SHIELD remotes) and a star button (onn, Google TV).
            KeyEvent.KEYCODE_MENU to 30002, KeyEvent.KEYCODE_MACRO_1 to 30003, KeyEvent.KEYCODE_BOOKMARK to 30003
        )
    }
}
