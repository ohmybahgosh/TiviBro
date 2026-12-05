/* Which TV each widget is for.  Picked when the widget is added (WidgetPickActivity, only with two or more TVs
   paired), changed later from the launcher's widget settings, or by tapping the TV's name on the widget (the next
   paired TV, round).  A widget nobody picked for, or whose TV was forgotten, uses the Quick Settings tile's TV, else
   the first paired one: with several TVs, a widget always works. */
package app.tivibro.phone.widget

import android.content.Context
import app.tivibro.phone.data.TvStore
import app.tivibro.phone.proto.Tv

object WidgetTvs {
    private const val PREFS = "widget_tvs"

    /** The TV for widget [widget] (any widget: Remote or Sports), or null with none paired. */
    fun get(ctx: Context, widget: Int): Tv? {
        val store = TvStore(ctx)
        val all = store.load()
        val id = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("w$widget", null)
        return all.firstOrNull { it.id == id } ?: store.tileChoice() ?: all.firstOrNull()
    }

    fun set(ctx: Context, widget: Int, tvId: String) { ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("w$widget", tvId).apply() }

    /** The next paired TV for widget [widget] (round), kept, and returned; null when there's only one (or none). */
    fun next(ctx: Context, widget: Int): Tv? {
        val all = TvStore(ctx).load()
        if (all.size < 2) return null
        val cur = get(ctx, widget)
        val n = all[(all.indexOfFirst { it.id == cur?.id } + 1).mod(all.size)]
        set(ctx, widget, n.id)
        return n
    }

    /** Whether there's a choice to make (two or more TVs paired). */
    fun several(ctx: Context) = TvStore(ctx).load().size > 1

    /** Removed widgets: their choices go. */
    fun forget(ctx: Context, widgets: IntArray) {
        val e = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
        widgets.forEach { e.remove("w$it") }
        e.apply()
    }
}
