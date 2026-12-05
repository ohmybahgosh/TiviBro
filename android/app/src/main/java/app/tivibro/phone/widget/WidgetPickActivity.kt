/* Which TV a widget is for: shown when a Remote or Sports widget is added with two or more TVs paired, and from the
   launcher's widget settings (long-press the widget, then the pencil or Widget settings) to change it later.  With
   one TV (or none) there's nothing to pick, and the widget is added straight away. */
package app.tivibro.phone.widget

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Tv
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.tivibro.phone.I18n
import app.tivibro.phone.data.TvStore
import app.tivibro.phone.tr
import app.tivibro.phone.ui.Accent
import app.tivibro.phone.ui.Muted
import app.tivibro.phone.ui.Panel
import app.tivibro.phone.ui.Panel2
import app.tivibro.phone.ui.TbTheme

class WidgetPickActivity : ComponentActivity() {
    // The list of paired TVs; picking one keeps it for this widget, draws the widget again and closes.
    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        I18n.ensure(this)
        val widget = intent?.extras?.getInt(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID) ?: AppWidgetManager.INVALID_APPWIDGET_ID
        // Backed out: the widget isn't added (Android's rule for a widget's set-up screen).
        setResult(Activity.RESULT_CANCELED, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widget))
        if (widget == AppWidgetManager.INVALID_APPWIDGET_ID) { finish(); return }
        val tvs = TvStore(this).load()
        if (tvs.size < 2) { done(widget); return }
        val cur = WidgetTvs.get(this, widget)?.id
        setContent {
            TbTheme {
                Surface(color = Panel, shape = MaterialTheme.shapes.large, modifier = Modifier.padding(20.dp).fillMaxWidth()) {
                    Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(tr("Which TV is this widget for?"), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Text(tr("Change it later by tapping the TV's name on the widget, or in the widget's settings."), color = Muted, style = MaterialTheme.typography.bodySmall)
                        Spacer(Modifier.width(1.dp).padding(top = 6.dp))
                        tvs.forEach { tv ->
                            Surface(color = Panel2, shape = MaterialTheme.shapes.medium) {
                                Row(Modifier.fillMaxWidth().clickable { WidgetTvs.set(this@WidgetPickActivity, widget, tv.id); done(widget) }.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Icon(Icons.Rounded.Tv, null, tint = Accent)
                                    Spacer(Modifier.width(14.dp))
                                    Text(tv.name, Modifier.weight(1f), fontWeight = FontWeight.SemiBold)
                                    if (tv.id == cur) Icon(Icons.Rounded.CheckCircle, tr("Picked"), tint = Accent)
                                }
                            }
                        }
                        TextButton(onClick = { finish() }, modifier = Modifier.align(Alignment.End)) { Text(tr("Cancel")) }
                    }
                }
            }
        }
    }

    // Kept: the widget is drawn for its TV, and Android told the set-up went through.
    private fun done(widget: Int) {
        RemoteWidget.drawAll(this)
        SportsWidget.drawAll(this)
        setResult(Activity.RESULT_OK, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widget))
        finish()
    }
}
