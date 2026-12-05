/* The Remote's direction pad: one big circle where each quarter is a button, like the TV remote's ring, so a
   thumb finds it without looking.  Up, down, left and right are the four wedges round OK in the middle.
     Tap a wedge: that arrow.  Keep a wedge pressed: it repeats (down a long list), faster after a moment.
     Tap OK: OK.  Keep OK pressed: Hold OK (options), once.
     A swipe that starts on the pad sends nothing: it turns the Remote's page.
   The wedge being pressed lights up, with a tick of haptics for each press and repeat. */
package app.tivibro.phone.ui

import app.tivibro.phone.tr

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowLeft
import androidx.compose.material.icons.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.abs
import kotlin.math.hypot

/** Which part of the pad a point at ([x], [y]) from its centre is in: "ok" inside [okR], else the wedge's arrow. */
internal fun padPart(x: Float, y: Float, okR: Float): String = when {
    hypot(x, y) <= okR -> "ok"
    abs(x) > abs(y) -> if (x > 0) "right" else "left"
    else -> if (y > 0) "down" else "up"
}

/* The pad itself, [size] across.  [onKey] gets "up", "down", "left", "right", "ok" or "hold". */
@Composable
fun DPad(size: Dp, onKey: (String) -> Unit) {
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val send by rememberUpdatedState(onKey)
    var lit by remember { mutableStateOf("") }
    val okSize = size * 0.38f
    Box(
        Modifier.size(size).clip(CircleShape)
            // For TalkBack: each part as its own action.
            .semantics {
                role = Role.Button; contentDescription = tr("Arrows and OK")
                customActions = listOf("up" to tr("Up"), "down" to tr("Down"), "left" to tr("Left"), "right" to tr("Right"), "ok" to "OK", "hold" to tr("Hold OK for options"))
                    .map { (k, label) -> CustomAccessibilityAction(label) { send(k); true } }
            }
            .pointerInput(Unit) {
                awaitEachGesture {
                    val down = awaitFirstDown(requireUnconsumed = false)
                    val c = Offset(this.size.width / 2f, this.size.height / 2f)
                    val part = padPart(down.position.x - c.x, down.position.y - c.y, okSize.toPx() / 2f)
                    val slop = viewConfiguration.touchSlop
                    lit = part
                    var sent = false
                    var swiped = false
                    /* A press waits a moment before it counts, so a swipe across the pad (to the next page) sends
                       nothing.  An arrow then goes and repeats while pressed; OK held long enough is Hold OK. */
                    val timer = scope.launch {
                        if (part != "ok") {
                            delay(110); sent = true
                            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove); send(part)
                            delay(340)
                            var n = 0
                            while (true) { haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove); send(part); delay(if (n++ < 6) 160 else 90) }
                        } else {
                            delay(550); sent = true
                            haptic.performHapticFeedback(HapticFeedbackType.LongPress); send("hold")
                        }
                    }
                    // Until the finger lifts: moving further than a tap would is a swipe, and cancels the press.
                    while (true) {
                        val ev = awaitPointerEvent()
                        val ch = ev.changes.firstOrNull { it.id == down.id }
                        if (ch == null || !ch.pressed) break
                        if (!swiped && (ch.position - down.position).getDistance() > slop) { swiped = true; timer.cancel(); lit = "" }
                    }
                    timer.cancel()
                    if (!sent && !swiped) { haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove); send(part) }
                    lit = ""
                }
            },
        contentAlignment = Alignment.Center,
    ) {
        // The ring, the lit wedge and the OK disc.
        Canvas(Modifier.fillMaxSize()) {
            drawCircle(Panel)
            drawCircle(Line, style = Stroke(1.dp.toPx()))
            val start = when (lit) { "right" -> -45f; "down" -> 45f; "left" -> 135f; "up" -> 225f; else -> null }
            if (start != null) drawArc(Accent.copy(alpha = 0.22f), start, 90f, useCenter = true, size = Size(this.size.width, this.size.height))
            drawCircle(if (lit == "ok") Accent.copy(alpha = 0.8f) else Accent, radius = okSize.toPx() / 2f)
        }
        val arrow = size * 0.16f
        val edge = size / 2 - arrow * 0.85f
        Icon(Icons.Rounded.KeyboardArrowUp, null, tint = TextHi, modifier = Modifier.size(arrow).offset(y = -edge))
        Icon(Icons.Rounded.KeyboardArrowDown, null, tint = TextHi, modifier = Modifier.size(arrow).offset(y = edge))
        Icon(Icons.Rounded.KeyboardArrowLeft, null, tint = TextHi, modifier = Modifier.size(arrow).offset(x = -edge))
        Icon(Icons.Rounded.KeyboardArrowRight, null, tint = TextHi, modifier = Modifier.size(arrow).offset(x = edge))
        Text("OK", color = OnAccent, fontWeight = FontWeight.Bold, fontSize = 22.sp)
    }
}
