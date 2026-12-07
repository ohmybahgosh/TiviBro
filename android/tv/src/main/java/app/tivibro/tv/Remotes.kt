package app.tivibro.tv

import android.content.Context
import android.hardware.input.InputManager
import android.view.InputDevice
import android.view.KeyEvent
import org.json.JSONArray
import org.json.JSONObject

/**
 * The remotes connected to the box and which of TiviBro's buttons each one really has (app/js/keymap.js box
 * remotes): Android reads every remote's key layout, so InputDevice.hasKeys says, before anything is pressed,
 * whether it has colour buttons, Menu, play controls, channel buttons, numbers or a star button.  The page asks
 * for it (Bridge.remotes) and is told again when a remote connects or goes (the tivibro-remotes event).
 *
 * Built-in inputs are left out: the box's own power and HDMI-CEC devices claim keys no remote in the hand has.
 */
object Remotes {
    /** TiviBro's button names and the Android key codes that give each one (any of them is enough). */
    private val BUTTONS = linkedMapOf(
        "ok" to intArrayOf(KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER),
        "back" to intArrayOf(KeyEvent.KEYCODE_BACK),
        "menu" to intArrayOf(KeyEvent.KEYCODE_MENU),
        "info" to intArrayOf(KeyEvent.KEYCODE_INFO),
        "guide" to intArrayOf(KeyEvent.KEYCODE_GUIDE),
        "red" to intArrayOf(KeyEvent.KEYCODE_PROG_RED), "green" to intArrayOf(KeyEvent.KEYCODE_PROG_GREEN),
        "yellow" to intArrayOf(KeyEvent.KEYCODE_PROG_YELLOW), "blue" to intArrayOf(KeyEvent.KEYCODE_PROG_BLUE),
        "playpause" to intArrayOf(KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE, KeyEvent.KEYCODE_MEDIA_PLAY),
        "rew" to intArrayOf(KeyEvent.KEYCODE_MEDIA_REWIND), "ff" to intArrayOf(KeyEvent.KEYCODE_MEDIA_FAST_FORWARD),
        "stop" to intArrayOf(KeyEvent.KEYCODE_MEDIA_STOP), "rec" to intArrayOf(KeyEvent.KEYCODE_MEDIA_RECORD),
        "chup" to intArrayOf(KeyEvent.KEYCODE_CHANNEL_UP), "chdown" to intArrayOf(KeyEvent.KEYCODE_CHANNEL_DOWN),
        "numbers" to intArrayOf(KeyEvent.KEYCODE_1),
        "star" to intArrayOf(KeyEvent.KEYCODE_MACRO_1, KeyEvent.KEYCODE_BOOKMARK)
    )

    /* Inputs that aren't a remote in the hand: the box's own power, HDMI-CEC and touch devices, and the software
       remotes phone apps use (NVIDIA's IPControl and "ask" remote, Fire TV's kcmouse), which claim every key. */
    private val BUILT_IN = Regex("cec|gpio|power|hdmi|virtual|uinput|sensor|touch|ipcontrol|ask-remote|remoteservice|kcmouse", RegexOption.IGNORE_CASE)

    /** { remotes: [{ name, vendor, product, keyboard, keys: { ok: true, red: false, ... } }], maker, model } as JSON. */
    fun snapshot(context: Context): String {
        val list = JSONArray()
        for (id in InputDevice.getDeviceIds()) {
            val dev = try { InputDevice.getDevice(id) } catch (e: Exception) { android.util.Log.w("TiviBroRemotes", "device $id: $e"); null } ?: continue
            if (dev.isVirtual || BUILT_IN.containsMatchIn(dev.name ?: "")) continue
            val src = dev.sources
            val keyish = src and InputDevice.SOURCE_KEYBOARD == InputDevice.SOURCE_KEYBOARD || src and InputDevice.SOURCE_DPAD == InputDevice.SOURCE_DPAD
            if (!keyish) { android.util.Log.i("TiviBroRemotes", "no keys: ${dev.name} sources=$src"); continue }
            val keys = JSONObject()
            for ((name, codes) in BUTTONS) keys.put(name, dev.hasKeys(*codes).any { it })
            // A remote with no OK or arrows (a volume knob, a power button) isn't one to steer TiviBro with.
            if (!keys.optBoolean("ok") && !dev.hasKeys(KeyEvent.KEYCODE_DPAD_UP)[0]) { android.util.Log.i("TiviBroRemotes", "not a remote: ${dev.name}"); continue }
            list.put(JSONObject().put("name", dev.name ?: "").put("vendor", dev.vendorId).put("product", dev.productId)
                .put("keyboard", dev.keyboardType == InputDevice.KEYBOARD_TYPE_ALPHABETIC).put("keys", keys))
        }
        // The box's maker: with no remote listed, the page assumes the one the box comes with (keymap.js KNOWN).
        return JSONObject().put("remotes", list).put("maker", android.os.Build.MANUFACTURER ?: "").put("model", android.os.Build.MODEL ?: "").toString()
    }

    /** Calls [changed] when a remote connects, goes or changes; returns what stops it. */
    fun watch(context: Context, changed: () -> Unit): () -> Unit {
        val im = context.getSystemService(Context.INPUT_SERVICE) as InputManager
        val l = object : InputManager.InputDeviceListener {
            override fun onInputDeviceAdded(deviceId: Int) = changed()
            override fun onInputDeviceRemoved(deviceId: Int) = changed()
            override fun onInputDeviceChanged(deviceId: Int) = changed()
        }
        im.registerInputDeviceListener(l, null)
        return { im.unregisterInputDeviceListener(l) }
    }
}
