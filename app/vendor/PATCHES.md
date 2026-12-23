# Vendor patches

`mpegts.js` (1.8.0) has four small null checks added, so events that arrive from the demux worker
after a player was destroyed (common when zapping fast or reconnecting) are ignored instead of
throwing "Cannot read properties of null (reading 'notifyBufferedPositionChanged')":

- `MEDIA_SEGMENT` / `INIT_SEGMENT` handlers: `e._mse_controller&&…`, `e._loading_controller&&…`, `e._config&&…`
- `_onMSEUpdateEnd` (two copies): `this._config&&…`, `this._loading_controller&&…`

Resuming where it was (Dec 22, a 4K Plex movie through the sound converter on a C2): `IOController.pause` kept
`_currentRange.to + 1` as the place to read on from, but right after a seek or a resume the range is `{ from, to: -1 }`
until the first bytes arrive, so a pause then kept 0.  The next resume asked for the stream without a Range, from
the start: the helper took that as the start asked for again, threw away the conversion and began it at the movie's
first time, and the picture ran dry and reconnected every few minutes.  `pause` now keeps `_currentRange.from` while
nothing has arrived (`to < from`).

Closed captions: `parseH264Payload` hands every H.264 SEI that carries "GA94" caption data (ATSC A/53,
CEA-608) to `onPESPrivateData` as `{ pid: -608, data, pts }`, a copy of just that NAL, so it reaches the
page as `PES_PRIVATE_DATA_ARRIVED` (from the worker too).  `app/js/captions.js` decodes it.

Worker URL made once (issue #52): mpegts builds its demux worker with webworkify, which turned the whole
library's source into a new Blob and Blob URL on every player and never revoked it.  Every channel change
left one behind, in the browser's blob storage where the app's own memory figures don't see it, so hours of
zapping on a TV with little memory ran it out.  The URL is now made the first time and kept in
`self.__tbWorkerURL<module>`, and every later worker starts from it (mpegts never revokes `objectURL`).

Letting go of a stalled stream: `FetchStreamLoader.abort` never aborted a fetch that was buffering on Chrome
(it waited for the next chunk to cancel it), and Chrome 53 (webOS 4) has no AbortController at all.  So a
stream that had stopped sending, the usual reason to reconnect, kept its connection to the provider open
until the helper's idle timeout, and the reconnect needed a second connection (refused by providers that
allow one).  The loader now keeps its reader (`_reader`, set in `open`) and `abort` cancels it whenever it
doesn't call the AbortController; `_pump` stops at once after an abort (no "complete" or error after it).

Letting go after the browser dropped the buffers (issue #70): `MSEController.flush` read `buffered` from a
SourceBuffer the browser had already removed and threw, so the player's unload stopped halfway and its stream kept
loading, each piece throwing again.  `flush` now catches per buffer, `_needCleanupSourceBuffer` and
`_doCleanupSourceBuffer` skip a buffer whose `buffered` can't be read, and `Transmuxer._onWorkerMessage` drops a
message that arrives after destroy (`!this._emitter`, "Cannot read property 'emit' of null").

A late "updateend" after shutdown (issue #74): when the browser had removed a SourceBuffer, the MediaSource is "closed" and
`MSEController.shutdown` skipped taking the SourceBuffer listeners off along with `removeSourceBuffer`.  A queued "updateend" then ran
`_onSourceBufferUpdateEnd` on the emptied queues ("Cannot read property 'length' of null").  The listeners now come off whatever the
MediaSource's state, and `_onSourceBufferUpdateEnd` returns at once when the controller has been shut down or destroyed.

A big jump in the sound's timestamps (issue #81): `_remuxAudio` filled any gap in the sound with silent frames, one per
21 ms, and added them with `T.push.apply(T,C)`.  A channel whose sound timestamps jumped by hours made hundreds of thousands of
frames and threw "Maximum call stack size exceeded" (shown as "ts engine net error: Exception").  Gaps are now filled only up to
10 s (`s<=1e4`); a bigger jump is joined up like on Safari, and the frames are added with `concat`.

A player closed from inside its own error (issue #91): when a SourceBuffer append fails, `_doAppendSegments` reports the
error, and TiviBro closes that player and tries the next one before the report returns.  `_onSourceBufferUpdateEnd` and
`_onSourceOpen` then went on to announce "updateend" or "sourceopen" on the player that was already closed ("Cannot read
property 'emit' of null").  Both now check `this._emitter` first.

Small forward jumps in a live channel's timestamps (issue #346): some providers' HEVC channels skip ahead 0.4 to 5 s about
every 10 s.  The remuxer held the last frame through each jump (and filled the sound with silence), so the picture stopped for
a moment every time; the app's hop over the gap (player.js hopAhead) still showed a short stop on webOS 6.  `MP4Remuxer.remux`
now joins up forward jumps of 0.25 to 10 s on live streams (`this._isLive`): it finds them in the video's timestamps and moves
every later sample of both tracks back by the same amount (`this._tbJ`), as the TV's own player does.  `seek` and
`insertDiscontinuity` start it over.  Movies keep their timestamps.

Cleaning up behind the picture on channels with long keyframe intervals (issue #346): `_doCleanupSourceBuffer` removes a
range of what was played up to a few seconds behind the playhead.  The browser then also removes every picture after that
point up to the next keyframe (the Media Source rules: those pictures depend on removed ones), which with a keyframe
only every 10 s included the pictures about to be shown: a hole just before every keyframe, that the player had to hop.
`appendMediaSegment` now keeps the keyframes' times from each video segment's sync points (`this._tbK`, the last 300),
and `_doRemoveRanges` removes the picture only up to the last keyframe before the range's end (nothing when there is
none in the range).  The sound is removed as before.

Re-apply after upgrading mpegts.js.  `hls.min.js` (1.5.20) is unmodified.

## qrcode.js

qrcode-generator 2.0.4 by Kazuhiko Arase (MIT), `dist/qrcode.js` from npm, unchanged.  Draws the QR code on the TV's first-run tour that opens the web editor on a phone.

A frame of another codec than the stream's sound (issue #247): `dispatchAudioInitSegment` built the sound's
settings from `null` when a frame's codec didn't match the one the stream started with (an E-AC-3 channel sending
one frame of something else), and threw "Cannot read property 'frame_size' of null".  The AAC, AC-3 and E-AC-3
branches now return without an init segment for such a frame (`if(!i)return;` and the same for `a` and `s`).

A statistics report after destroy (issue #326, webOS 4): the transmuxing controller's report timer could fire once more after
the controller let go of its loader, and `_reportStatisticsInfo` read `this._ioctl.currentURL` from null ("Cannot read property
'currentURL' of null").  It now returns at once when there is no loader.

An empty trim range (issue #336): `_doCleanupSourceBuffer` can queue a range whose end is not past its start when the
kept-behind settings are small, and `SourceBuffer.remove` throws for it ("The end value provided must be greater than the
start value").  `_doRemoveRanges` now skips such a range (`n.end>n.start&&t.remove(...)`).

## dash.js (4.7.4)

One ClearKey session per channel (issue #452): for ClearKey with keys from the playlist, the protection controller's
`_loadOrCreateKeySession` (minified `Z`) builds "keyids" init data, which has no PSSH, so it skipped the check for init
data it had already seen and made a new key session each time the manifest was read again.  A live channel that reloads
its manifest every 2 seconds piled up sessions for as long as it played.  The ClearKey branch now asks the same check first:
`e&&e.initData?(G(e.initData)||A.createKeySession(e)):...`.

A gap jump after the player was closed (issues #450 and #451): on a live stream the gap controller jumps a gap in the
buffer from a timer, and that timer could fire after zapping had reset the player, throwing "Cannot read properties
of null (reading 'getStreamId')".  The timer now does nothing when there is no active stream
(`if(!c.getActiveStream())return void(g=null);`).
