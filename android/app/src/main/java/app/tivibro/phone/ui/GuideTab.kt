/* The guide on the phone, built for a small screen instead of a squeezed TV grid: pick a time (Now, or
   any hour in the next day and a half) and a group, and each channel shows what is on then and what
   comes after.  Tap a channel for its whole schedule, day by day, with descriptions: watch it on the TV,
   or set a reminder that the TV keeps (the TV's own reminders, also while TiviBro is closed). */
package app.tivibro.phone.ui

import app.tivibro.phone.tr

import androidx.compose.foundation.background
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.tivibro.phone.proto.Chan
import app.tivibro.phone.proto.GuideRow
import app.tivibro.phone.proto.Lineup
import app.tivibro.phone.proto.Programme
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.layout.ContentScale
import coil.compose.AsyncImage
import app.tivibro.phone.proto.Schedule
import app.tivibro.phone.proto.TbException
import kotlinx.coroutines.launch
import java.text.DateFormat
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

private const val PAGE = 60
private fun time(t: Long): String = DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(t))
private fun dayStart(t: Long): Long = Calendar.getInstance().apply { timeInMillis = t; set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0) }.timeInMillis
private fun dayName(t: Long, now: Long): String {
    val d = ((dayStart(t) - dayStart(now)) / 86_400_000L).toInt()
    return when (d) { 0 -> tr("Today"); 1 -> tr("Tomorrow"); -1 -> tr("Yesterday"); else -> SimpleDateFormat("EEE d MMM", Locale.getDefault()).format(Date(t)) }
}

/** The times to pick from: Now, then every hour for a day and a half. */
private fun times(now: Long): List<Pair<Long?, String>> {
    val c = Calendar.getInstance().apply { timeInMillis = now; set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0); add(Calendar.HOUR_OF_DAY, 1) }
    val out = mutableListOf<Pair<Long?, String>>(null to tr("Now"))
    for (i in 0 until 36) {
        val t = c.timeInMillis
        val h = c.get(Calendar.HOUR_OF_DAY)
        out += t to (if (h == 0 || i == 0 && dayStart(t) != dayStart(now)) dayName(t, now) + " " else "") + time(t)
        c.add(Calendar.HOUR_OF_DAY, 1)
    }
    return out
}

@Composable
fun GuideTab(model: AppModel, id: String, lineup: Lineup?, lineupNote: String, playing: String, now: Long, onPlay: (Chan) -> Unit, onOpen: () -> Unit, onRetry: () -> Unit, onReminders: (() -> Unit)? = null) {
    if (lineup == null) { LineupWaiting(lineupNote, onOpen, onRetry); return }
    var at by rememberSaveable { mutableStateOf<Long?>(null) }
    var group by rememberSaveable { mutableStateOf("") }
    // Guide rows by channel key, for the time and group picked; pages asked for as the list scrolls.
    val rows = remember(at, group) { mutableStateMapOf<String, GuideRow>() }
    val asked = remember(at, group) { mutableStateMapOf<Int, Boolean>() }
    var error by remember(at, group) { mutableStateOf<String?>(null) }
    var open by remember { mutableStateOf<Chan?>(null) }
    var options by remember { mutableStateOf<Chan?>(null) }
    var details by remember { mutableStateOf<Pair<Chan, Programme>?>(null) }
    val scope = rememberCoroutineScope()
    val list = remember(lineup, group) { if (group.isBlank()) lineup.all else lineup.groups.firstOrNull { it.id == group }?.keys?.mapNotNull { lineup.byKey[it] } ?: lineup.all }
    val state = rememberLazyListState()
    val choices = remember(now / 3_600_000L) { times(now) }

    fun load(page: Int) {
        if (asked[page] == true) return
        asked[page] = true
        scope.launch {
            try {
                val p = model.guide(id, group, at, page * PAGE, PAGE)
                p.rows.forEach { rows[it.key] = it }
            } catch (e: TbException) { error = e.message; asked.remove(page) }
            catch (e: Exception) { error = tr("The TV didn't answer.  Is it on, and on the same network?"); asked.remove(page) }
        }
    }
    LaunchedEffect(at, group) { state.scrollToItem(0); load(0) }

    Column(Modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            LazyRow(contentPadding = PaddingValues(start = 16.dp, end = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.weight(1f)) {
                items(choices, key = { it.first ?: 0L }) { (t, label) -> GroupChip(label, at == t) { at = t } }
            }
            // Every reminder set on the TV, to see or cancel (RemindersScreen.kt).
            if (onReminders != null) IconButton(onClick = onReminders) { Icon(Icons.Rounded.NotificationsActive, tr("Your reminders"), tint = Accent) }
        }
        LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(vertical = 6.dp)) {
            item { GroupChip(tr("All"), group.isBlank()) { group = "" } }
            items(lineup.groups, key = { it.id }) { g -> GroupChip(g.name, group == g.id) { group = g.id } }
        }
        error?.let { Text(it, color = Bad, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(16.dp, 4.dp)) }
        LazyColumn(state = state, contentPadding = PaddingValues(bottom = 24.dp), modifier = Modifier.fillMaxSize()) {
            itemsIndexed(list, key = { _, c -> c.k }) { i, c ->
                LaunchedEffect(i / PAGE) { load(i / PAGE) }
                GuideChannelRow(c, rows[c.k], c.k == playing, at ?: now, now, onPlay = { onPlay(c) }, onLong = { options = c }, onSchedule = { open = c }) { p -> details = c to p }
                HorizontalDivider(color = Line.copy(alpha = 0.5f), thickness = 0.5.dp, modifier = Modifier.padding(start = 74.dp))
            }
        }
    }
    open?.let { c -> ScheduleSheet(model, id, c, at, c.k == playing, onPlay = { onPlay(c); open = null }, onDismiss = { open = null }) }
    details?.let { (c, p) -> ProgrammeSheet(model, id, c.k, p.start, p, playing, onPlay = { k -> lineup.byKey[k]?.let(onPlay) }, onSchedule = { open = c }, onDismiss = { details = null }) }
    options?.let { c -> ChannelSheet(model, id, c, c.k == playing, onPlay = { onPlay(c) }, onSchedule = { open = c }, onDismiss = { options = null }, group = group) }
}

@Composable
fun LineupWaiting(note: String, onOpen: () -> Unit, onRetry: () -> Unit) {
    Column(Modifier.fillMaxSize().padding(28.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        when (note) {
            "closed" -> { Text(tr("TiviBro is closed on the TV."), textAlign = TextAlign.Center); Spacer(Modifier.height(16.dp)); Button(onClick = onOpen) { Text(tr("Open TiviBro")) } }
            "none" -> { Text(tr("The TV didn't send its channel list."), textAlign = TextAlign.Center); Spacer(Modifier.height(16.dp)); Button(onClick = onRetry) { Text(tr("Try again")) } }
            else -> { CircularProgressIndicator(); Spacer(Modifier.height(16.dp)); Text(tr("Getting the channel list from the TV…"), color = Muted) }
        }
    }
}

// Tap: what's on, in full (ProgrammeSheet, with the channel's schedule one tap on).  The logo: the schedule
// (a tap on the name would reach the title too: Compose makes small tap targets 48 dp tall).  The play button:
// straight to the TV.  Long press: the channel's options.
@OptIn(ExperimentalFoundationApi::class)
@Composable
internal fun GuideChannelRow(c: Chan, row: GuideRow?, playing: Boolean, at: Long, now: Long, onPlay: () -> Unit, onLong: () -> Unit, onSchedule: () -> Unit, onDetails: (Programme) -> Unit) {
    val progs = row?.progs
    val first = progs?.firstOrNull { it.end > at }
    val after = progs?.filter { it.start >= (first?.end ?: Long.MAX_VALUE) }?.take(2).orEmpty()
    Row(
        Modifier.fillMaxWidth().combinedClickable(onClickLabel = if (first != null) tr("Details") else tr("Schedule"), onLongClickLabel = tr("Channel options"), onLongClick = onLong,
            onClick = { if (first != null) onDetails(first) else onSchedule() }).background(if (playing) Panel else Color.Transparent).padding(16.dp, 12.dp),
        verticalAlignment = Alignment.Top,
    ) {
        Box(Modifier.clickable(onClickLabel = tr("Schedule"), onClick = onSchedule)) { Logo(c.logo, c.number, 44.dp) }
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            // The channel: number, name and its picture (HD, 4K) when its name says.
            Text(listOf((if (c.number.isNotBlank()) c.number + "  " else "") + c.name, row?.quality.orEmpty()).filter { it.isNotBlank() }.joinToString("  ·  "),
                color = if (playing) Accent else Muted, style = MaterialTheme.typography.labelMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (c.dead || row?.dead == true) NotPlayingTag()
            when {
                row == null || progs == null -> Text("…", color = Muted)
                first == null -> Text(tr("No guide information"), color = Muted, style = MaterialTheme.typography.bodyMedium)
                else -> {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(first.title, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                        if (first.reminder) { Spacer(Modifier.width(6.dp)); Icon(Icons.Rounded.NotificationsActive, tr("Reminder set"), tint = Accent, modifier = Modifier.size(14.dp)) }
                    }
                    // The episode: its number and its own title (TMDB's), when the TV knows them.
                    if (first.epTitle.isNotBlank()) Text(listOf(first.ep, first.epTitle).filter { it.isNotBlank() }.joinToString("  ·  "), color = TextHi, style = MaterialTheme.typography.bodySmall,
                        maxLines = 1, overflow = TextOverflow.Ellipsis)
                    // What it is: the kind, NEW, the age rating, then the movie's or show's facts (year, genres, score).
                    KindTags(first, Modifier.padding(top = 4.dp), showEp = first.epTitle.isBlank())
                    first.movie?.let { mv -> Text(listOf(mv.cert, mv.facts).filter { it.isNotBlank() }.joinToString("  ·  "), color = Muted, style = MaterialTheme.typography.labelSmall, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 3.dp)) }
                    // A taste of it: two lines of its description (the guide's, else TMDB's summary).
                    if (first.desc.isNotBlank()) Text(first.desc, color = Muted, style = MaterialTheme.typography.bodySmall, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 4.dp))
                    // When: the times, how far along and how long is left (or when it starts).
                    Row(Modifier.padding(top = 5.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(time(first.start) + " – " + time(first.end), color = Muted, style = MaterialTheme.typography.labelSmall)
                        if (first.on(now)) {
                            Spacer(Modifier.width(8.dp))
                            LinearProgressIndicator(progress = { ((now - first.start).toFloat() / (first.end - first.start)).coerceIn(0f, 1f) }, color = Accent, trackColor = Panel2, modifier = Modifier.weight(1f).height(3.dp))
                            Spacer(Modifier.width(8.dp))
                            Text(tr("{n} min left", "n" to maxOf(1L, (first.end - now) / 60_000).toInt()), color = Muted, style = MaterialTheme.typography.labelSmall)
                        }
                    }
                    // What comes after, as two small cards.
                    if (after.isNotEmpty()) Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        after.forEach { p ->
                            Column(Modifier.weight(1f).clip(RoundedCornerShape(10.dp)).background(Panel).clickable(onClickLabel = tr("Details")) { onDetails(p) }.padding(9.dp, 6.dp)) {
                                Text(time(p.start), color = Muted, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, maxLines = 1)
                                Text(p.title, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                        }
                        if (after.size == 1) Spacer(Modifier.weight(1f))
                    }
                }
            }
        }
        first?.movie?.poster?.takeIf { it.isNotBlank() }?.let { url ->
            Spacer(Modifier.width(8.dp))
            AsyncImage(model = url, contentDescription = first.title, contentScale = ContentScale.Crop, modifier = Modifier.width(64.dp).height(96.dp).clip(RoundedCornerShape(8.dp)))
        }
        IconButton(onClick = onPlay) {
            Icon(Icons.Rounded.PlayArrow, if (playing) tr("On the TV now") else tr("Watch {x} on TV", "x" to c.name), tint = if (playing) Accent else Muted)
        }
    }
}

/** One channel's schedule, day by day: watch now, or set reminders for later. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ScheduleSheet(model: AppModel, id: String, c: Chan, at: Long?, playing: Boolean, onPlay: () -> Unit, onDismiss: () -> Unit) {
    val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var sch by remember { mutableStateOf<Schedule?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    val reminders = remember { mutableStateMapOf<Long, Boolean>() }
    var details by remember { mutableStateOf<Programme?>(null) }
    val scope = rememberCoroutineScope()
    val now = System.currentTimeMillis()
    LaunchedEffect(c.k) {
        try { sch = model.schedule(id, c.k) } catch (e: TbException) { error = e.message } catch (e: Exception) { error = tr("The TV didn't answer.") }
    }
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheet, containerColor = Panel) {
        Column(Modifier.fillMaxHeight(0.92f)) {
            Row(Modifier.padding(16.dp, 0.dp, 16.dp, 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Logo(c.logo, c.number, 48.dp)
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(c.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    if ((sch?.catchupDays ?: 0) > 0) Text(tr("Catch-up {n} days", "n" to sch!!.catchupDays), color = Muted, style = MaterialTheme.typography.labelSmall)
                }
                Button(onClick = onPlay, enabled = !playing) { Icon(Icons.Rounded.PlayArrow, null, Modifier.size(18.dp)); Spacer(Modifier.width(6.dp)); Text(if (playing) tr("On the TV") else tr("Watch on TV")) }
            }
            val s = sch
            when {
                error != null -> Text(error!!, color = Bad, modifier = Modifier.padding(16.dp))
                s == null -> Box(Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                s.progs.isEmpty() -> Text(tr("No guide information for this channel."), color = Muted, modifier = Modifier.padding(16.dp))
                else -> {
                    val days = remember(s) { s.progs.map { dayStart(it.start) }.distinct() }
                    var day by remember(s) { mutableStateOf(dayStart(at ?: now).takeIf { it in days } ?: days.first()) }
                    LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(bottom = 8.dp)) {
                        items(days) { d -> GroupChip(dayName(d, now), day == d) { day = d } }
                    }
                    val list = remember(s, day) { s.progs.filter { dayStart(it.start) == day } }
                    val listState = rememberLazyListState()
                    LaunchedEffect(list) {
                        val target = at ?: now
                        val i = list.indexOfFirst { it.end > target }
                        if (i > 0) listState.scrollToItem(i - 1)
                    }
                    LazyColumn(state = listState, contentPadding = PaddingValues(bottom = 32.dp)) {
                        // Keys stay unique even if two programmes ever share a start (Schedule.clean leaves out such pairs).
                        itemsIndexed(list, key = { i, p -> "${p.start}:$i" }) { _, p ->
                            val set = reminders[p.start] ?: p.reminder
                            ProgrammeRow(p, now, set, onClick = { details = p },
                                onWatch = if (p.on(now)) onPlay else null,
                                onRemind = if (p.start > now) ({
                                    scope.launch {
                                        try { reminders[p.start] = model.remind(id, c.k, p.start, !set); model.say(if (!set) tr("Reminder set on the TV for {x}", "x" to (time(p.start))) else tr("Reminder removed")) }
                                        catch (e: Exception) { model.say(e.message ?: tr("The TV didn't answer.")) }
                                    }
                                    Unit
                                }) else null)
                        }
                    }
                }
            }
        }
    }
    details?.let { p -> ProgrammeSheet(model, id, c.k, p.start, p, if (playing) c.k else "", onPlay = { onPlay() }, onSchedule = null, onDismiss = { details = null }) }
}

@Composable
private fun ProgrammeRow(p: Programme, now: Long, reminder: Boolean, onClick: () -> Unit, onWatch: (() -> Unit)?, onRemind: (() -> Unit)?) {
    val on = p.on(now)
    val past = p.end <= now
    Column(Modifier.fillMaxWidth().clickable(onClick = onClick).background(if (on) Panel else Color.Transparent).padding(16.dp, 10.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(time(p.start), color = if (on) Accent else Muted, style = MaterialTheme.typography.labelMedium, modifier = Modifier.width(72.dp))
            p.movie?.poster?.takeIf { it.isNotBlank() }?.let { url ->
                AsyncImage(model = url, contentDescription = null, contentScale = ContentScale.Crop,
                    modifier = Modifier.padding(end = 10.dp).width(36.dp).height(54.dp).clip(RoundedCornerShape(6.dp)))
            }
            Column(Modifier.weight(1f)) {
                Text(p.title, fontWeight = if (on) FontWeight.SemiBold else FontWeight.Normal, color = if (past) Muted else TextHi, maxLines = 1, overflow = TextOverflow.Ellipsis)
                p.movie?.let { mv -> Text(mv.facts, color = Accent, style = MaterialTheme.typography.labelSmall, maxLines = 1, overflow = TextOverflow.Ellipsis) }
                KindTags(p, Modifier.padding(top = 2.dp))
                if (p.desc.isNotBlank()) Text(p.desc, color = Muted, style = MaterialTheme.typography.bodySmall, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 2.dp))
                if (on) {
                    Spacer(Modifier.height(4.dp))
                    LinearProgressIndicator(progress = { ((now - p.start).toFloat() / (p.end - p.start)).coerceIn(0f, 1f) }, color = Accent, trackColor = Panel2, modifier = Modifier.fillMaxWidth().height(3.dp))
                }
            }
            when {
                onWatch != null -> IconButton(onClick = onWatch) { Icon(Icons.Rounded.PlayArrow, tr("Watch on TV"), tint = Accent) }
                onRemind != null -> IconButton(onClick = onRemind) {
                    Icon(if (reminder) Icons.Rounded.NotificationsActive else Icons.Rounded.Notifications, if (reminder) tr("Remove the reminder") else tr("Remind me"), tint = if (reminder) Accent else Muted)
                }
            }
        }
    }
}
