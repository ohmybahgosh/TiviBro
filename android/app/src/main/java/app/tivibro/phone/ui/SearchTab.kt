/* Search on the phone: one box over everything on the TV (ask "find", app/js/phone.js): channels by name with what's on
   them, what's on now and later in the guide, and the provider's movies and shows.  Chips narrow it to one kind, each
   with its count.  A channel or a programme on now plays on the TV; a programme later opens its details (a reminder,
   other showings); a movie or show opens its page (VodTab's DetailsSheet).  Asked again 350 ms after the last letter. */
package app.tivibro.phone.ui

import app.tivibro.phone.tr

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.tivibro.phone.proto.FindProg
import app.tivibro.phone.proto.FindResult
import app.tivibro.phone.proto.TbException
import app.tivibro.phone.proto.VodItem
import coil.compose.AsyncImage
import kotlinx.coroutines.delay
import java.text.DateFormat
import java.util.Date

private fun clockOf(t: Long): String = DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(t))

/** The kinds of result, for the chips: the id, its name, and how many the answer has. */
private val KINDS = listOf("all" to "All", "chans" to "Channels", "now" to "On now", "later" to "Coming up", "movies" to "Movies", "shows" to "Shows")
private fun countOf(r: FindResult, k: String) = when (k) { "chans" -> r.chans.size; "now" -> r.now.size; "later" -> r.later.size; "movies" -> r.movies.size; "shows" -> r.shows.size; else -> r.count }

/* The Search tab: the box (focused when it opens), the chips once something is found, then the results by kind.
   [playing]: the channel on the TV now (its rows say so); [onPlay] plays a channel (its key and name) on the TV. */
@Composable
fun SearchTab(model: AppModel, id: String, playing: String, now: Long, onPlay: (String, String) -> Unit) {
    var q by rememberSaveable { mutableStateOf("") }
    var kind by rememberSaveable { mutableStateOf("all") }
    var res by remember { mutableStateOf<FindResult?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var prog by remember { mutableStateOf<FindProg?>(null) }
    var vod by remember { mutableStateOf<Pair<String, VodItem>?>(null) }
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { runCatching { focus.requestFocus() } }
    // Asked a moment after the last letter; two letters at least.
    LaunchedEffect(q) {
        val t = q.trim()
        if (t.length < 2) { res = null; error = null; return@LaunchedEffect }
        delay(350)
        busy = true
        try { res = model.find(id, t); error = null }
        catch (e: TbException) { error = e.message ?: tr("The TV said no") }
        catch (e: Exception) { error = tr("The TV didn't answer.  Is it on, and on the same network?") }
        busy = false
    }
    Column(Modifier.fillMaxSize()) {
        OutlinedTextField(
            value = q, onValueChange = { q = it }, singleLine = true,
            placeholder = { Text(tr("Search channels, shows, movies")) },
            leadingIcon = { Icon(Icons.Rounded.Search, null, tint = if (q.isBlank()) Muted else Accent) },
            trailingIcon = {
                if (busy) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = Accent)
                else if (q.isNotEmpty()) IconButton(onClick = { q = "" }) { Icon(Icons.Rounded.Close, tr("Clear")) }
            },
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search), keyboardActions = KeyboardActions(onSearch = {}),
            shape = RoundedCornerShape(28.dp),
            colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Accent, unfocusedBorderColor = Line, focusedContainerColor = Panel, unfocusedContainerColor = Panel),
            modifier = Modifier.fillMaxWidth().padding(16.dp, 4.dp, 16.dp, 10.dp).focusRequester(focus),
        )
        val r = res
        when {
            error != null -> Note(error!!)
            q.trim().length < 2 -> Note(tr("Channels, what's on now and later, and your provider's movies and shows."))
            r == null -> Note(tr("Looking…"))
            r.count == 0 -> Note(tr("Nothing on the TV matches \"{x}\".", "x" to q.trim()))
            else -> {
                // The chips: a kind with nothing in it isn't offered.
                Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    KINDS.filter { (k, _) -> k == "all" || countOf(r, k) > 0 }.forEach { (k, name) -> Chip(tr(name) + "  " + countOf(r, k), on = kind == k) { kind = k } }
                }
                Spacer(Modifier.height(6.dp))
                Results(r, kind, playing, now, onChan = { k, n -> onPlay(k, n) }, onProg = { p -> if (p.prog.on(now)) onPlay(p.key, p.channel) else prog = p },
                    onProgInfo = { prog = it }, onVod = { k, it -> vod = k to it }, onMore = { kind = it })
            }
        }
    }
    prog?.let { p -> ProgrammeSheet(model, id, p.key, p.prog.start, p.prog, playing, onPlay = { k -> onPlay(k, p.channel) }, onSchedule = null, onDismiss = { prog = null }) }
    vod?.let { (k, it) -> DetailsSheet(model, id, k, it, onDismiss = { vod = null }) }
}

/* The results: with All, a few of each kind under its heading (See all opens that kind); with a kind, all of it. */
@Composable
internal fun Results(r: FindResult, kind: String, playing: String, now: Long, onChan: (String, String) -> Unit, onProg: (FindProg) -> Unit, onProgInfo: (FindProg) -> Unit,
                    onVod: (String, VodItem) -> Unit, onMore: (String) -> Unit) {
    val all = kind == "all"
    LazyColumn(contentPadding = PaddingValues(bottom = 24.dp), modifier = Modifier.fillMaxSize()) {
        fun head(k: String, title: String, n: Int) { if (all && n > 0) item(key = "h$k") { Head(tr(title), if (n > 4 && k != "movies" && k != "shows") { { onMore(k) } } else null) } }
        if (all || kind == "now") { head("now", "On now", r.now.size); items(if (all) r.now.take(4) else r.now, key = { "n" + it.key + it.prog.start }) { ProgRow(it, it.key == playing, now, { onProg(it) }, { onProgInfo(it) }) } }
        if (all || kind == "movies" || kind == "shows") {
            listOf("movies" to r.movies, "shows" to r.shows).filter { (k, l) -> l.isNotEmpty() && (all || kind == k) }.forEach { (k, l) ->
                item(key = "v$k") {
                    if (all) Head(tr(if (k == "movies") "Movies" else "Shows"), null)
                    if (all) LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) { items(l, key = { k + it.id }) { Poster(it, Modifier.width(104.dp)) { onVod(if (k == "movies") "movie" else "series", it) } } }
                    else Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                        l.chunked(3).forEach { row -> Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) { row.forEach { Poster(it, Modifier.weight(1f)) { onVod(if (k == "movies") "movie" else "series", it) } }; repeat(3 - row.size) { Spacer(Modifier.weight(1f)) } } }
                    }
                }
            }
        }
        if (all || kind == "later") { head("later", "Coming up", r.later.size); items(if (all) r.later.take(4) else r.later, key = { "l" + it.key + it.prog.start }) { ProgRow(it, false, now, { onProg(it) }, { onProgInfo(it) }) } }
        if (all || kind == "chans") {
            head("chans", "Channels", r.chans.size)
            items(if (all) r.chans.take(4) else r.chans, key = { "c" + it.key }) { c ->
                ResultRow(c.logo, c.number, c.name, listOf(c.number, c.quality, c.now).filter { it.isNotBlank() }.joinToString("  ·  "), c.key == playing, play = true) { onChan(c.key, c.name) }
            }
        }
    }
}

@Composable
private fun Head(title: String, onAll: (() -> Unit)?) {
    Row(Modifier.fillMaxWidth().padding(20.dp, 18.dp, 20.dp, 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(title.uppercase(), color = Muted, fontSize = 12.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp, modifier = Modifier.weight(1f))
        if (onAll != null) Text(tr("See all"), color = Accent, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.clickable(onClick = onAll))
    }
}

/** A programme found: its channel's logo, the title, its channel and time; on now with a play button and how far along. */
@Composable
private fun ProgRow(p: FindProg, playing: Boolean, now: Long, onClick: () -> Unit, onInfo: () -> Unit) {
    val pr = p.prog
    val sub = listOf(p.channel, (if (pr.on(now)) tr("until {x}", "x" to clockOf(pr.end)) else clockOf(pr.start)), pr.ep).filter { it.isNotBlank() }.joinToString("  ·  ")
    Row(Modifier.fillMaxWidth().clickable(onClick = onInfo).padding(16.dp, 9.dp), verticalAlignment = Alignment.CenterVertically) {
        Logo(p.logo, p.number, 44.dp)
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Text(pr.title, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis, color = if (playing) Accent else TextHi)
            Text(sub, color = Muted, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (pr.on(now)) LinearProgressIndicator(progress = { ((now - pr.start).toFloat() / (pr.end - pr.start)).coerceIn(0f, 1f) }, color = Accent, trackColor = Panel2,
                modifier = Modifier.padding(top = 5.dp).fillMaxWidth(0.6f).height(3.dp))
        }
        if (pr.on(now)) PlayDot(onClick)
    }
}

/** A channel found: its logo, name and what's on it, and a play button. */
@Composable
private fun ResultRow(logo: String, number: String, title: String, sub: String, playing: Boolean, play: Boolean, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(onClick = onClick).padding(16.dp, 9.dp), verticalAlignment = Alignment.CenterVertically) {
        Logo(logo, number, 44.dp)
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Text(title, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis, color = if (playing) Accent else TextHi)
            if (sub.isNotBlank()) Text(sub, color = Muted, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (play) PlayDot(onClick)
    }
}

@Composable
private fun PlayDot(onClick: () -> Unit) {
    Box(Modifier.size(36.dp).clip(CircleShape).background(Panel2).clickable(onClickLabel = tr("Watch on TV"), onClick = onClick), contentAlignment = Alignment.Center) {
        Icon(Icons.Rounded.PlayArrow, tr("Watch on TV"), tint = TextHi, modifier = Modifier.size(20.dp))
    }
}

/** A movie or show found: its poster (its name while there's none), name, year and rating. */
@Composable
private fun Poster(it: VodItem, modifier: Modifier, onClick: () -> Unit) {
    Column(modifier.clickable(onClick = onClick)) {
        Box(Modifier.fillMaxWidth().aspectRatio(2f / 3f).clip(RoundedCornerShape(12.dp)).background(Panel2), contentAlignment = Alignment.Center) {
            Text(it.name, color = Muted, style = MaterialTheme.typography.labelSmall, maxLines = 4, modifier = Modifier.padding(8.dp))
            if (it.cover.isNotBlank()) AsyncImage(model = it.cover, contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
        }
        Spacer(Modifier.height(6.dp))
        Text(it.name, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
        val sub = listOf(it.year, it.rating.takeIf { r -> r.isNotBlank() }?.let { r -> "★ $r" }.orEmpty()).filter { s -> s.isNotBlank() }.joinToString("  ")
        if (sub.isNotBlank()) Text(sub, color = Muted, style = MaterialTheme.typography.labelSmall, maxLines = 1)
    }
}

@Composable
private fun Chip(label: String, on: Boolean, onClick: () -> Unit) {
    val shape = RoundedCornerShape(18.dp)
    Text(label, color = if (on) TextHi else Muted, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1,
        modifier = Modifier.clip(shape).background(if (on) LIT else Panel).border(1.dp, if (on) Accent else Line, shape).clickable(onClick = onClick).padding(14.dp, 8.dp))
}

@Composable
private fun Note(text: String) {
    Text(text, color = Muted, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.fillMaxWidth().padding(28.dp, 24.dp))
}
