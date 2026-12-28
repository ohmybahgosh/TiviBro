package app.tivibro.tv

import android.content.Context
import android.graphics.Color
import android.media.MediaCodecInfo
import android.media.MediaCodecList
import android.os.Handler
import android.os.Looper
import android.view.SurfaceView
import android.view.ViewGroup
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.PlaybackParameters
import androidx.media3.common.Player
import androidx.media3.common.TrackSelectionOverride
import androidx.media3.common.Tracks
import androidx.media3.common.text.Cue
import androidx.media3.common.text.CueGroup
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.common.audio.ChannelMixingAudioProcessor
import androidx.media3.common.audio.ChannelMixingMatrix
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.mediacodec.MediaCodecSelector
import androidx.media3.exoplayer.trackselection.DefaultTrackSelector
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.audio.AudioCapabilities
import androidx.media3.exoplayer.audio.ForwardingAudioSink
import androidx.media3.exoplayer.audio.AudioSink
import androidx.media3.exoplayer.audio.DefaultAudioSink
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import org.json.JSONArray
import org.json.JSONObject

/**
 * The box's own player (Media3 ExoPlayer) under the TV app's WebView, for what the WebView can't play well: AC-3,
 * E-AC-3 and DTS sent on to the receiver, HDR, and the box's own decoders for anything else.  The page uses it as it
 * uses the TV's own player on webOS (app/js/boxvideo.js puts it behind the page's video element), through
 * TvActivity.Bridge: open, play, pause, seek, stop, rate, audio, rect, and a snapshot of where it is ([snapshot]),
 * read by the page a few times a second.
 *
 * The picture is a SurfaceView behind the WebView, placed where the page's video element is ([rect]); the WebView is
 * transparent while it plays.  Everything here runs on the main thread (the bridge posts to it); [snapshot] is the
 * one thing read from the bridge's own thread.
 */
@OptIn(UnstableApi::class)
class BoxPlayer(private val activity: android.app.Activity, private val root: FrameLayout, private val web: WebView) {
    companion object {
        /** Multiview's other boxes as video at once (the box with sound is the main player): three makes four boxes, and
         *  one more for the moment a swap keeps the old box moving while the new one starts. */
        const val MAX_TILES = 4

        /* The sounds the page may need converted, by the names it uses (caps.js): the box's decoder types for each,
           and Android's encoding for sending it on to a receiver as it is.  FLAC and ALAC are never sent on. */
        private val SOUNDS = listOf(
            Triple("dts", listOf(MimeTypes.AUDIO_DTS, MimeTypes.AUDIO_DTS_HD), C.ENCODING_DTS),
            Triple("truehd", listOf(MimeTypes.AUDIO_TRUEHD), C.ENCODING_DOLBY_TRUEHD),
            Triple("ac3", listOf(MimeTypes.AUDIO_AC3), C.ENCODING_AC3),
            Triple("eac3", listOf(MimeTypes.AUDIO_E_AC3), C.ENCODING_E_AC3),
            Triple("flac", listOf(MimeTypes.AUDIO_FLAC), C.ENCODING_INVALID),
            Triple("alac", listOf(MimeTypes.AUDIO_ALAC), C.ENCODING_INVALID))

        /** What the box can play of those, for the page (caps.js boxAudio): { dec: { dts: true... }, pass: {...} },
         *  dec its own decoders, pass what the receiver or TV on its HDMI takes as it is (not while the box's effects
         *  shape the sound: BoxSound decodes it then).  The page sends the rest through the audio converter. */
        fun caps(ctx: Context): String {
            val decoders = try { MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos.filter { !it.isEncoder } } catch (e: Exception) { emptyList() }
            val types = decoders.flatMap { it.supportedTypes.asList() }.map { it.lowercase() }.toSet()
            // HEVC 10-bit (Main 10): Plex's converter can then send HDR10 as HEVC instead of tone mapping it (plexpage.js).
            val hevc10 = decoders.any { d -> d.supportedTypes.any { it.equals("video/hevc", true) } && try { d.getCapabilitiesForType("video/hevc").profileLevels.any { it.profile == MediaCodecInfo.CodecProfileLevel.HEVCProfileMain10 } } catch (e: Exception) { false } }
            @Suppress("DEPRECATION")
            val out = try { AudioCapabilities.getCapabilities(ctx, AudioAttributes.DEFAULT, null) } catch (e: Exception) { AudioCapabilities.DEFAULT_AUDIO_CAPABILITIES }
            val dec = JSONObject(); val pass = JSONObject()
            SOUNDS.forEach { (name, mimes, enc) ->
                dec.put(name, mimes.any { it.lowercase() in types })
                pass.put(name, enc != C.ENCODING_INVALID && out.supportsEncoding(enc))
            }
            // AV1 and VP9 too: a Plex movie in them with Opus sound plays as it is instead of the far server converting it.
            val vdec = JSONObject().put("hevc", "video/hevc" in types).put("hevc10", hevc10)
                .put("av1", "video/av01" in types).put("vp9", "video/x-vnd.on2.vp9" in types)
            dec.put("opus", "audio/opus" in types)
            return JSONObject().put("dec", dec).put("pass", pass).put("vdec", vdec).toString()
        }
    }

    private val main = Handler(Looper.getMainLooper())
    private val ctx = root.context
    private var player: ExoPlayer? = null
    private var surface: SurfaceView? = null
    private var seq = 0
    private var error = ""
    private var errorCode = 0
    private var sound: BoxSound? = null
    private var fx = JSONObject()
    private var matchRate = false
    private var keepMode = false      // Stay switched: the display mode isn't put back between videos
    private var rateWait = 0          // seconds the video waits after a switch (the TV or receiver catching up)
    private var rateDouble = true     // 25 and 30 fps at 50 and 60 Hz; off for TVs that smooth motion themselves (#565)
    private var modeBefore = -1
    private var cues: List<Cue> = emptyList()
    private var ccPicked = false
    private var textPick = ""
    // The page's volume for this video (a channel's offset), kept so Listen on the phone can mute and give it back.
    private var wantVolume = 1f

    init {
        /* Listen on the phone (ListenTap) starting or ending: the box's own sound off or back, and the page told
           (player.js listenChanged), which sets up again a video whose sound the box only passes on. */
        ListenTap.changed = { applyVolume(); web.evaluateJavascript("window.dispatchEvent(new CustomEvent('tivibro-listen'))", null) }
    }

    /** Where the player is, as JSON, for the page (app/js/boxvideo.js): kept fresh by [tick]. */
    @Volatile var snapshot = "{\"state\":\"idle\"}"
        private set

    /* A video from its address (the network helper's, usually): opts { ua, start (seconds), live }.  Any video before
       it stops first. */
    fun open(url: String, opts: String) {
        stop()
        val o = try { JSONObject(opts) } catch (e: Exception) { JSONObject() }
        val http = DefaultHttpDataSource.Factory().setAllowCrossProtocolRedirects(true)
            .setConnectTimeoutMs(15000).setReadTimeoutMs(20000)
        o.optString("ua").takeIf { it.isNotEmpty() }?.let { http.setUserAgent(it) }
        fx = o.optJSONObject("fx") ?: JSONObject()
        /* Settings > Playback > The box's player (player.js boxOpts): rate 'off' | 'play' | 'stay', wait (seconds after a
           switch), decoder 'hw' | 'sw', tunnel, pass (surround to the receiver), buffer 'small' | 'normal' | 'large'.
           matchRate is the older form of rate 'play'. */
        val box = o.optJSONObject("box") ?: JSONObject()
        val rateMode = box.optString("rate", if (o.optBoolean("matchRate")) "play" else "off")
        matchRate = rateMode != "off"; keepMode = rateMode == "stay"
        rateWait = box.optInt("wait", 0).coerceIn(0, 10)
        rateDouble = box.optBoolean("double", true)
        val syncUs = box.optLong("sync", 0L).coerceIn(-5000L, 5000L) * 1000L
        /* Surround the box decodes itself (AAC 7.1 from a Plex movie, Opus, FLAC) as stereo: played as 8 channels of
           PCM on the Shield into a TV, the sound crackled with underruns.  Dolby passed on is untouched. */
        // Listening on the phone: always decoded here and mixed to stereo, so ListenTap has the sound to send.
        val stereo = box.optBoolean("stereo", true) || ListenTap.on
        val shaping = BoxSound.wanted(fx)
        val decodeHere = shaping || !box.optBoolean("pass", true) || ListenTap.on
        /* The box's decoders first; sound the box can't decode goes to the receiver as it is (passthrough), as the box's
           audio settings allow.  With dialogue boost or night mode on, the sound is decoded here instead (no
           passthrough), so the box's audio effects can shape it (BoxSound). */
        val renderers = object : DefaultRenderersFactory(ctx) {
            @Suppress("DEPRECATION")
            override fun buildAudioSink(context: android.content.Context, enableFloatOutput: Boolean, enableAudioTrackPlaybackParams: Boolean): AudioSink? {
                // Decoded surround to stereo (stereo on): before, unless the page asks for every channel.
                val b = DefaultAudioSink.Builder(context).setEnableAudioTrackPlaybackParams(enableAudioTrackPlaybackParams)
                // Last in the chain: the copy for Listen on the phone (ListenTap; nothing is copied while no one listens).
                b.setAudioProcessors(if (stereo) arrayOf(downmix(), ListenTap.tee()) else arrayOf(ListenTap.tee()))
                if (decodeHere) b.setAudioCapabilities(AudioCapabilities.DEFAULT_AUDIO_CAPABILITIES)
                val sink: AudioSink? = b.build()
                /* Audio sync (the page's Audio sync, ms, sound later when positive): the picture follows the sound's
                   clock, so the clock is reported that much ahead and the picture shows that much sooner against the
                   sound.  Works for passed-on Dolby too, which the WebView can't play to move. */
                /* Listen on the phone too (ListenTap): the media time of the sound going in, and where the box's own
                   sound is playing, so the copy goes to the phone in step with the picture. */
                return if (sink == null) sink else object : ForwardingAudioSink(sink) {
                    override fun handleBuffer(buffer: java.nio.ByteBuffer, presentationTimeUs: Long, encodedAccessUnitCount: Int): Boolean {
                        ListenTap.inUs = presentationTimeUs
                        return super.handleBuffer(buffer, presentationTimeUs, encodedAccessUnitCount)
                    }
                    override fun getCurrentPositionUs(sourceEnded: Boolean): Long {
                        val p = super.getCurrentPositionUs(sourceEnded)
                        if (p == AudioSink.CURRENT_POSITION_NOT_SET) return p
                        ListenTap.playedUs = p
                        return if (syncUs == 0L) p else (p + syncUs).coerceAtLeast(0)
                    }
                }
            }
        }.setEnableDecoderFallback(true)
        // Software first: the box's software video decoders before its chip's, for a channel the chip shows wrong.
        if (box.optString("decoder") == "sw") renderers.setMediaCodecSelector { mime, secure, tunneling ->
            val list = MediaCodecSelector.DEFAULT.getDecoderInfos(mime, secure, tunneling)
            /* The Shield lists Android's own decoder by its old name (OMX.google.h264.decoder) without the software
               flag, so the name counts too. */
            if (MimeTypes.isVideo(mime)) list.sortedBy { if (it.softwareOnly || it.name.startsWith("OMX.google.") || it.name.startsWith("c2.android.")) 0 else 1 } else list
        }
        /* How much video is kept ahead (Media3's defaults are Normal): Smaller starts sooner, Larger rides out a shaky
           connection.  Milliseconds: least kept, most kept, before starting, before going on after running dry. */
        val load = when (box.optString("buffer")) {
            "small" -> DefaultLoadControl.Builder().setBufferDurationsMs(15000, 30000, 1000, 2000).build()
            "large" -> DefaultLoadControl.Builder().setBufferDurationsMs(60000, 120000, 4000, 8000).build()
            else -> DefaultLoadControl()
        }
        /* Tunneled playback: the video chip keeps picture and sound together.  Not while the box's effects shape the
           sound (BoxSound works on the player's own audio session). */
        val selector = DefaultTrackSelector(ctx)
        if (box.optBoolean("tunnel") && !shaping) selector.setParameters(selector.buildUponParameters().setTunnelingEnabled(true))
        /* Closed captions inside an MPEG-TS stream (most IPTV): the extractor exposes them only when told to look for
           them (seen on the Shield: a US channel's CEA-608 captions, which the page's own demuxer found, never showed). */
        val extractors = androidx.media3.extractor.DefaultExtractorsFactory().setTsSubtitleFormats(listOf(
            androidx.media3.common.Format.Builder().setSampleMimeType(MimeTypes.APPLICATION_CEA608).setAccessibilityChannel(1).build()))
        val p = ExoPlayer.Builder(ctx, renderers).setMediaSourceFactory(DefaultMediaSourceFactory(http, extractors)).setLoadControl(load).setTrackSelector(selector).build()
        p.addListener(listener)
        val sv = SurfaceView(ctx)
        root.addView(sv, 0, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        p.setVideoSurfaceView(sv)
        web.setBackgroundColor(Color.TRANSPARENT)
        player = p; surface = sv; error = ""; errorCode = 0; cues = emptyList(); ccPicked = false; textPick = ""
        applyVolume()                     // quiet from the start while the sound goes to a phone
        /* No subtitle track until the page picks one (boxvideo.js texts) or captions turn up (pickCaptions): Media3
           would otherwise turn on a stream's DEFAULT subtitles by itself, which the page doesn't show (seen on the Shield). */
        p.trackSelectionParameters = p.trackSelectionParameters.buildUpon().setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true).build()
        // The page's preferred sound language first (Settings > Audio and subtitles), before any track is picked.
        o.optString("lang").takeIf { it.isNotEmpty() }?.let { p.trackSelectionParameters = p.trackSelectionParameters.buildUpon().setPreferredAudioLanguage(it).build() }
        p.setMediaItem(MediaItem.fromUri(url))
        val start = (o.optDouble("start", 0.0) * 1000).toLong()
        if (start > 0) p.seekTo(start)
        p.playWhenReady = true
        p.prepare()
        tick()
    }

    /* Mixing 6 or 8 decoded channels (Android's order: front left, front right, centre, LFE, back left, back right,
       then side left, side right) into stereo, the centre (voices) and the rest at -3 dB, the LFE left out, scaled
       so a loud scene seldom clips. */
    private fun downmix(): ChannelMixingAudioProcessor {
        val p = ChannelMixingAudioProcessor()
        fun matrix(n: Int): ChannelMixingMatrix {
            val c = FloatArray(n * 2)
            fun put(ch: Int, l: Float, r: Float) { c[ch * 2] = l; c[ch * 2 + 1] = r }
            val m = 0.707f
            put(0, 1f, 0f); put(1, 0f, 1f); put(2, m, m); put(3, 0f, 0f); put(4, m, 0f); put(5, 0f, m)
            if (n == 8) { put(6, m, 0f); put(7, 0f, m) }
            /* Scaled by the front channel and the centre only (-4.6 dB): scaled by every channel that goes in (-7.7 dB),
               a 5.1 movie's dialogue in the centre came out about 11 dB down, too quiet to hear on the onn 4K Pro. */
            val sum = 1f + m
            for (i in c.indices) c[i] /= sum
            return ChannelMixingMatrix(n, 2, c)
        }
        p.putChannelMixingMatrix(ChannelMixingMatrix.createForConstantGain(1, 2))
        p.putChannelMixingMatrix(ChannelMixingMatrix.createForConstantGain(2, 2))
        p.putChannelMixingMatrix(matrix(6))
        p.putChannelMixingMatrix(matrix(8))
        // Other counts (3, 4, 5, 7 channels) as they are: a count with no matrix would stop the sound altogether.
        for (n in listOf(3, 4, 5, 7)) p.putChannelMixingMatrix(ChannelMixingMatrix(n, n, FloatArray(n * n) { if (it / n == it % n) 1f else 0f }))
        return p
    }

    fun play() { player?.play(); tick() }
    fun pause() { player?.pause(); tick() }
    fun seek(sec: Double) { player?.seekTo((sec * 1000).toLong().coerceAtLeast(0)); tick() }
    fun rate(r: Float) { player?.playbackParameters = PlaybackParameters(r.coerceIn(0.25f, 4f)); tick() }
    // A channel's own volume (0 to 1), below the box's: the page's offset for a channel that's louder than the rest.
    fun volume(v: Float) { wantVolume = v.coerceIn(0f, 1f); applyVolume() }
    // The page's volume, or none while the sound goes to a phone instead (the copy is taken before the volume).
    private fun applyVolume() { player?.volume = if (ListenTap.on) 0f else wantVolume }

    /** Stops and lets the box's decoders go; the WebView covers the screen again. */
    fun stop() {
        main.removeCallbacks(ticker)
        fpsCounted = 0f; counting = false; countTries = 0          // the next video's rate is its own
        sound?.release(); sound = null
        if (!keepMode) restoreMode()
        player?.let { it.removeListener(listener); it.release() }
        player = null
        surface?.let { root.removeView(it) }
        surface = null
        if (tiles.isEmpty()) web.setBackgroundColor(Color.BLACK)
        snapshot = "{\"state\":\"idle\"}"
        cues = emptyList()
    }

    /* The picture where the page's video element is: its rectangle in the page's CSS pixels, and the page's width
       (window.innerWidth), so it scales to the WebView's real pixels whatever the box's density. */
    fun rect(x: Double, y: Double, w: Double, h: Double, pageWidth: Double) {
        page = doubleArrayOf(x, y, w, h, pageWidth)
        val k = scale(pageWidth)
        area = intArrayOf((x * k).toInt(), (y * k).toInt(), (w * k).toInt().coerceAtLeast(1), (h * k).toInt().coerceAtLeast(1))
        fit()
    }
    // The page's last rect, kept so the picture can be placed again when the window changes size (refit).
    private var page: DoubleArray? = null
    /* Screen pixels per CSS pixel: the WebView's width as drawn (in picture-in-picture the activity keeps the WebView
       at the screen's size and shrinks it with scaleX, see TvActivity.pip), over the page's width. */
    private fun scale(pageWidth: Double): Double = if (pageWidth > 0) web.width * web.scaleX / pageWidth else 1.0
    /** The picture placed again after the window changed size (picture-in-picture in and out). */
    fun refit() {
        page?.let { rect(it[0], it[1], it[2], it[3], it[4]) }
        tilePages.toMap().forEach { (id, r) -> tileRect(id, r[0], r[1], r[2], r[3], r[4]) }
    }
    /* The picture exactly where the page says (boxvideo.js picture()): the page works out Original, Fill, Zoom and the
       fixed shapes (player.js aspectFit) from the video's size in the snapshot, so the surface is never stretched to a
       shape the page didn't choose (a 2.39:1 film looked squeezed).  Zoom may reach past the screen: it's cut there. */
    private var area: IntArray? = null
    private fun fit() {
        val sv = surface ?: return
        val a = area ?: return
        val lp = FrameLayout.LayoutParams(a[2].coerceAtLeast(1), a[3].coerceAtLeast(1))
        lp.leftMargin = a[0]; lp.topMargin = a[1]
        sv.layoutParams = lp
    }

    /* An audio track by its id from the snapshot ("<group>:<track>"), chosen over the player's own choice. */
    fun audio(id: String) {
        val p = player ?: return
        val (g, t) = id.split(":").map { it.toIntOrNull() ?: -1 }.let { (it.getOrElse(0) { -1 }) to (it.getOrElse(1) { -1 }) }
        val groups = p.currentTracks.groups
        val grp = groups.getOrNull(g) ?: return
        if (grp.type != C.TRACK_TYPE_AUDIO || t !in 0 until grp.length) return
        p.trackSelectionParameters = p.trackSelectionParameters.buildUpon()
            .setOverrideForType(TrackSelectionOverride(grp.mediaTrackGroup, t)).build()
        tick()
    }

    /* ---------- Multiview's other boxes (app/js/multiview.js) ----------
       On webOS the other boxes are the helper's moving pictures (one decoder for video).  A box has several decoders,
       so each other box is a real video here: a player of its own, its sound off, on a SurfaceView of its own behind
       the page where the box is.  At most MAX_TILES; the page falls back to the pictures when one fails. */
    private class Tile(val player: ExoPlayer, val view: SurfaceView) { @Volatile var state = "{\"state\":\"idle\"}" }
    private val tiles = java.util.concurrent.ConcurrentHashMap<String, Tile>()
    private val refused = java.util.Collections.newSetFromMap(java.util.concurrent.ConcurrentHashMap<String, Boolean>())

    /** A box's channel, muted, by its id (the page's box): opts { ua }. */
    fun tileOpen(id: String, url: String, opts: String) {
        tileStop(id)
        // No room: said in its state, so the page shows that box as pictures instead of a box that stays black.
        if (tiles.size >= MAX_TILES) { refused.add(id); return }
        val o = try { JSONObject(opts) } catch (e: Exception) { JSONObject() }
        val http = DefaultHttpDataSource.Factory().setAllowCrossProtocolRedirects(true).setConnectTimeoutMs(15000).setReadTimeoutMs(20000)
        o.optString("ua").takeIf { it.isNotEmpty() }?.let { http.setUserAgent(it) }
        /* A small buffer: a box without sound is live and only looked at, and the default (up to 50 s of video each)
           took well over 100 MB for four boxes, enough on a 1.7 GB Fire TV stick for Android to close the helper. */
        val load = DefaultLoadControl.Builder().setBufferDurationsMs(4000, 10000, 1500, 2500)
            .setTargetBufferBytes(8 * 1024 * 1024).setPrioritizeTimeOverSizeThresholds(false).build()
        val p = ExoPlayer.Builder(ctx).setMediaSourceFactory(DefaultMediaSourceFactory(http)).setLoadControl(load).build()
        p.volume = 0f
        // No sound or subtitles decoded for a box without sound: its decoders are the picture's alone.
        p.trackSelectionParameters = p.trackSelectionParameters.buildUpon().setTrackTypeDisabled(C.TRACK_TYPE_AUDIO, true).setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true).build()
        val sv = SurfaceView(ctx)
        // Over the main picture's surface: Multiview's picture in picture puts a small box over the big one.
        sv.setZOrderMediaOverlay(true)
        root.addView(sv, 0, FrameLayout.LayoutParams(1, 1))
        p.setVideoSurfaceView(sv)
        val t = Tile(p, sv)
        p.addListener(object : Player.Listener {
            override fun onEvents(player: Player, events: Player.Events) {
                val st = when (player.playbackState) { Player.STATE_BUFFERING -> "buffering"; Player.STATE_READY -> "ready"; Player.STATE_ENDED -> "ended"; else -> "idle" }
                t.state = JSONObject().put("state", st).put("playing", player.isPlaying).put("w", player.videoSize.width).put("err", player.playerError?.errorCodeName ?: "").toString()
            }
        })
        tiles[id] = t
        web.setBackgroundColor(Color.TRANSPARENT)
        p.setMediaItem(MediaItem.fromUri(url)); p.playWhenReady = true; p.prepare()
    }
    /* Multiview's sound moved between boxes without tuning anything again (multiview.js hear): the box given the
       sound decodes its audio track and plays it, the one it left stops decoding it.  Retuning both channels to
       swap them went black for a few seconds, and briefly needed a provider connection more than the boxes use. */
    fun tileSound(id: String, on: Boolean) {
        val t = tiles[id] ?: return
        t.player.trackSelectionParameters = t.player.trackSelectionParameters.buildUpon().setTrackTypeDisabled(C.TRACK_TYPE_AUDIO, !on).build()
        t.player.volume = if (on) 1f else 0f
    }
    /** The main video's sound off or back (Multiview's sound in another box), the same way. */
    fun sound(on: Boolean) {
        val p = player ?: return
        p.trackSelectionParameters = p.trackSelectionParameters.buildUpon().setTrackTypeDisabled(C.TRACK_TYPE_AUDIO, !on).build()
    }
    /** Where the box is on the page (its CSS pixels and the page's width, as [rect]). */
    fun tileRect(id: String, x: Double, y: Double, w: Double, h: Double, pageWidth: Double) {
        val t = tiles[id] ?: return
        tilePages[id] = doubleArrayOf(x, y, w, h, pageWidth)
        val k = scale(pageWidth)
        val lp = FrameLayout.LayoutParams((w * k).toInt().coerceAtLeast(1), (h * k).toInt().coerceAtLeast(1))
        lp.leftMargin = (x * k).toInt(); lp.topMargin = (y * k).toInt()
        t.view.layoutParams = lp
    }
    // Each tile's last rect on the page, for refit.
    private val tilePages = HashMap<String, DoubleArray>()
    fun tileStop(id: String) {
        tilePages.remove(id)
        val t = tiles.remove(id) ?: return
        t.player.release(); root.removeView(t.view)
        if (tiles.isEmpty() && player == null) web.setBackgroundColor(Color.BLACK)
    }
    fun tilesStop() { tiles.keys.toList().forEach { tileStop(it) } }
    /** A box's state as JSON ({ state, playing, w, err }), read from the bridge's thread. */
    fun tileState(id: String): String = tiles[id]?.state ?: if (id in refused) "{\"state\":\"gone\",\"err\":\"full\"}" else "{\"state\":\"gone\"}"

    private val listener = object : Player.Listener {
        override fun onEvents(player: Player, events: Player.Events) { tick() }
        // The sound's session: the box's effects go on it (dialogue boost, night mode, even volume).
        override fun onAudioSessionIdChanged(audioSessionId: Int) {
            sound?.release()
            sound = if (BoxSound.wanted(fx)) BoxSound.on(audioSessionId, fx) else null
        }
        override fun onTracksChanged(tracks: Tracks) { pickCaptions(tracks) }
        override fun onCues(cueGroup: CueGroup) { cues = cueGroup.cues; tick() }
        override fun onVideoSizeChanged(videoSize: androidx.media3.common.VideoSize) { fit(); if (matchRate) matchMode() }
        override fun onPlayerError(e: PlaybackException) { error = e.errorCodeName + ": " + (e.message ?: ""); errorCode = e.errorCode; tick() }
    }

    private val ticker = Runnable { tick() }

    /* Closed captions in the video (CEA-608, US channels): the player finds them in TS and HLS by itself, but picks a
       text track only when asked, so the captions track is chosen once it shows up (none of the file's own subtitles:
       the page reads and draws those, app/js/subs.js).  Their lines go to the page in the snapshot ("cc"), which draws
       them as it draws the TV's (player.js ccDraw), when Closed captions is on. */
    private fun pickCaptions(tracks: Tracks) {
        // What text the player found, in the box's log (adb logcat -s TiviBroBox), for checking captions on a real box.
        tracks.groups.filter { it.type == C.TRACK_TYPE_TEXT }.forEach { g ->
            (0 until g.length).forEach { android.util.Log.i("TiviBroBox", "text track " + g.getTrackFormat(it).let { f -> "${f.sampleMimeType} ${f.codecs} ${f.language} ${f.accessibilityChannel}" }) }
        }
        if (ccPicked || textPick.isNotEmpty()) return
        val p = player ?: return
        val grp = tracks.groups.firstOrNull { g -> g.type == C.TRACK_TYPE_TEXT && (0 until g.length).any { isCc(g.getTrackFormat(it)) } } ?: return
        ccPicked = true
        p.trackSelectionParameters = p.trackSelectionParameters.buildUpon().setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false)
            .setOverrideForType(TrackSelectionOverride(grp.mediaTrackGroup, 0)).build()
    }

    /* A subtitle track by its id from the snapshot ("<group>:<track>", the page's Subtitles menu), or "" for none:
       the closed captions come back then, when the channel has them.  One text track plays at a time. */
    fun text(id: String) {
        val p = player ?: return
        textPick = id; cues = emptyList()
        if (id.isEmpty()) {
            p.trackSelectionParameters = p.trackSelectionParameters.buildUpon().clearOverridesOfType(C.TRACK_TYPE_TEXT).setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true).build()
            ccPicked = false; pickCaptions(p.currentTracks); tick(); return
        }
        val (g, t) = id.split(":").map { it.toIntOrNull() ?: -1 }.let { (it.getOrElse(0) { -1 }) to (it.getOrElse(1) { -1 }) }
        val grp = p.currentTracks.groups.getOrNull(g) ?: return
        if (grp.type != C.TRACK_TYPE_TEXT || t !in 0 until grp.length) return
        p.trackSelectionParameters = p.trackSelectionParameters.buildUpon().setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false)
            .setOverrideForType(TrackSelectionOverride(grp.mediaTrackGroup, t)).build()
        tick()
    }

    // Is this one closed captions inside the video (CEA-608), not a subtitle track of its own.
    private fun isCc(f: androidx.media3.common.Format) = f.sampleMimeType == MimeTypes.APPLICATION_CEA608 || f.codecs == MimeTypes.APPLICATION_CEA608

    // The captions on screen now: text, line (and whether it's a fraction of the height or a row) and position across.
    private fun ccJson(): JSONArray {
        val out = JSONArray()
        cues.forEach { c ->
            val t = c.text?.toString()?.trim() ?: return@forEach
            if (t.isEmpty()) return@forEach
            out.put(JSONObject().put("t", t).put("l", if (c.line == Cue.DIMEN_UNSET) JSONObject.NULL else c.line.toDouble())
                .put("lt", c.lineType).put("p", if (c.position == Cue.DIMEN_UNSET) JSONObject.NULL else c.position.toDouble()))
        }
        return out
    }

    /* The box's display mode at the video's frame rate (24p films at 24 Hz, 50 Hz channels at 50): the mode with the
       box's current resolution whose refresh rate is a whole multiple of the video's; nothing when none is.  25 and
       30 fps (broadcast, often interlaced) take 50 and 60 Hz where the box has them (rateDouble, the default), as
       TiviMate does; otherwise the lowest.  The mode before comes back on stop.  Off unless the page asks (matchRate).  Each step is in the box's
       log (logcat tag TiviBroBox), issue #565. */
    private fun matchMode() {
        val p = player ?: return
        if (android.os.Build.VERSION.SDK_INT < 23) return
        val said = p.videoFormat?.frameRate ?: -1f
        val fps = if (said > 0f) said else fpsCounted
        // A live MPEG-TS stream seldom says its frame rate (issue #565: never switched): counted from the frames shown.
        if (fps <= 0f) { countFps(p); return }
        val display = activity.windowManager.defaultDisplay
        val now = display.mode
        val fits = display.supportedModes.filter { it.physicalWidth == now.physicalWidth && it.physicalHeight == now.physicalHeight }
            .filter { val k = it.refreshRate / fps; k >= 0.99f && Math.abs(k - Math.round(k)) < 0.01f }
        val tv = if (rateDouble && fps > 24.5f) fits.filter { it.refreshRate >= 47f } else emptyList()
        val best = (tv.ifEmpty { fits }).minByOrNull { it.refreshRate }
        android.util.Log.i("TiviBroBox", "frame rate " + "%.3f".format(fps) + (if (said > 0f) " (stream)" else " (counted)") + ", display " + "%.2f".format(now.refreshRate) +
            " Hz, modes at this size " + display.supportedModes.filter { it.physicalWidth == now.physicalWidth && it.physicalHeight == now.physicalHeight }.joinToString { "%.2f".format(it.refreshRate) } +
            ", switching to " + (best?.let { "%.2f".format(it.refreshRate) } ?: "none"))
        if (best == null || best.modeId == now.modeId) return
        if (modeBefore < 0) modeBefore = now.modeId
        val a = activity.window.attributes; a.preferredDisplayModeId = best.modeId; activity.window.attributes = a
        // The TV (and a receiver) show nothing for a moment while they switch: the video waits, then goes on.
        if (rateWait > 0 && p.playWhenReady) {
            p.playWhenReady = false
            main.postDelayed({ if (player === p) p.playWhenReady = true }, rateWait * 1000L)
        }
    }

    /* Frames shown over two and a half seconds, as a broadcast rate (23.976, 24, 25, 29.97, 30, 50, 59.94 or 60),
       then matchMode again.  A count off every rate (a stall while counting) is tried again, three times at most. */
    private var fpsCounted = 0f
    private var counting = false
    private var countTries = 0
    private fun countFps(p: ExoPlayer) {
        if (counting || fpsCounted > 0f || countTries >= 3) return
        countTries++
        val c0 = p.videoDecoderCounters ?: run { main.postDelayed({ if (player === p) countFps(p) }, 1000L); return }
        counting = true
        c0.ensureUpdated()
        val n0 = c0.renderedOutputBufferCount; val t0 = android.os.SystemClock.elapsedRealtime()
        main.postDelayed({
            counting = false
            if (player !== p) return@postDelayed
            val c = p.videoDecoderCounters ?: return@postDelayed
            c.ensureUpdated()
            val raw = (c.renderedOutputBufferCount - n0) * 1000f / (android.os.SystemClock.elapsedRealtime() - t0).coerceAtLeast(1L)
            val rate = floatArrayOf(23.976f, 24f, 25f, 29.97f, 30f, 50f, 59.94f, 60f).minByOrNull { Math.abs(it - raw) } ?: 0f
            android.util.Log.i("TiviBroBox", "frames counted: " + "%.2f".format(raw) + " a second" + (if (Math.abs(rate - raw) <= 1.5f) ", taken as $rate" else ", no rate near it"))
            if (Math.abs(rate - raw) <= 1.5f) { fpsCounted = rate; matchMode() } else main.postDelayed({ if (player === p) countFps(p) }, 3000L)
        }, 2500L)
    }

    // The display mode as it was before the video, once it stops.
    private fun restoreMode() {
        if (modeBefore < 0 || android.os.Build.VERSION.SDK_INT < 23) return
        val a = activity.window.attributes; a.preferredDisplayModeId = 0; activity.window.attributes = a
        modeBefore = -1
    }

    /* The snapshot made again, and again in a fifth of a second while a video is open: state, position, length,
       how far it has loaded, the picture's size, the audio tracks and any error. */
    private fun tick() {
        main.removeCallbacks(ticker)
        val p = player ?: return
        val state = when (p.playbackState) { Player.STATE_BUFFERING -> "buffering"; Player.STATE_READY -> "ready"; Player.STATE_ENDED -> "ended"; else -> "idle" }
        val dur = p.duration
        val audio = JSONArray()
        // The subtitle tracks (HLS and DASH subtitles, a file's own), for the page's Subtitles menu; captions apart.
        val text = JSONArray()
        p.currentTracks.groups.forEachIndexed { g, grp ->
            if (grp.type != C.TRACK_TYPE_TEXT) return@forEachIndexed
            for (t in 0 until grp.length) {
                val f = grp.getTrackFormat(t)
                if (isCc(f)) continue
                text.put(JSONObject().put("id", "$g:$t").put("lang", f.language ?: "").put("label", f.label ?: "").put("on", grp.isTrackSelected(t)))
            }
        }
        p.currentTracks.groups.forEachIndexed { g, grp ->
            if (grp.type != C.TRACK_TYPE_AUDIO) return@forEachIndexed
            for (t in 0 until grp.length) {
                val f = grp.getTrackFormat(t)
                audio.put(JSONObject().put("id", "$g:$t").put("lang", f.language ?: "").put("label", f.label ?: "")
                    .put("codec", f.sampleMimeType ?: "").put("ch", f.channelCount).put("on", grp.isTrackSelected(t))
                    .put("ok", grp.isTrackSupported(t)))
            }
        }
        snapshot = JSONObject().put("seq", ++seq).put("state", state).put("playing", p.isPlaying).put("want", p.playWhenReady)
            .put("pos", p.currentPosition / 1000.0).put("dur", if (dur == C.TIME_UNSET) -1.0 else dur / 1000.0)
            .put("buf", p.bufferedPosition / 1000.0).put("live", p.isCurrentMediaItemLive)
            // w as shown (anamorphic pixels); win: how far the stream can be gone back in (a live pause buffer's playlist)
            .put("w", Math.round(p.videoSize.width * p.videoSize.pixelWidthHeightRatio)).put("h", p.videoSize.height).put("rate", p.playbackParameters.speed.toDouble())
            .put("win", if (dur == C.TIME_UNSET || dur <= 0) 0.0 else dur / 1000.0)
            .put("audio", audio).put("text", text).put(if (textPick.isEmpty()) "cc" else "sub", ccJson()).put("ccTrack", ccPicked).put("err", error).put("errCode", errorCode).toString()
        main.postDelayed(ticker, 200)
    }
}
