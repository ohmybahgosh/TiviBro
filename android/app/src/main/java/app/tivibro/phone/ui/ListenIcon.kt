/* The Listen on this phone icon: a phone between the earcups of a pair of headphones (the TV's sound to this phone, and
   on to headphones).  Drawn as strokes like the app's other line icons; the same shape is res/drawable/ic_listen.xml
   for the notification and the Quick Settings tile. */
package app.tivibro.phone.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.dp

/** The shape, on a 24 × 24 grid: headband, two earcups, the phone and its home bar. */
const val LISTEN_PATH = "M4 14v-3a8 8 0 0 1 16 0v3M3 13h3v6H3zM18 13h3v6h-3zM9.5 9h5v12h-5zM11.5 18.5h1"

val ListenIcon: ImageVector by lazy {
    ImageVector.Builder("Listen", 24.dp, 24.dp, 24f, 24f)
        .addPath(
            pathData = PathParser().parsePathString(LISTEN_PATH).toNodes(),
            stroke = SolidColor(Color.Black), strokeLineWidth = 2f, strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round,
        )
        .build()
}
