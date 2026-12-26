package com.nifty50ops.watch.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nifty50ops.watch.data.WatchRepository
import com.nifty50ops.watch.data.WatchUi
import com.nifty50ops.watch.engine.DayDecision
import com.nifty50ops.watch.engine.DayState
import com.nifty50ops.watch.engine.FirstGo
import com.nifty50ops.watch.engine.Plan
import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.fmtIn
import com.nifty50ops.watch.engine.istClock
import com.nifty50ops.watch.engine.istDayLabel
import com.nifty50ops.watch.engine.num
import com.nifty50ops.watch.trades.TradeLog
import com.nifty50ops.watch.trades.TradeRecord
import com.nifty50ops.watch.ui.theme.Ink
import com.nifty50ops.watch.ui.theme.Numbers
import com.nifty50ops.watch.ui.theme.color

private val Card = RoundedCornerShape(20.dp)

@Composable
fun HomeScreen(ui: WatchUi, onEntered: () -> Unit, onOpenTrades: () -> Unit = {}, modifier: Modifier = Modifier) {
    val manual by com.nifty50ops.watch.data.WatchRepository.manual.collectAsState()
    val ctx = androidx.compose.ui.platform.LocalContext.current
    Column(
        modifier.verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        if (manual.lock?.locked == true) {
            Column(
                Modifier.fillMaxWidth().clip(Card)
                    .background(Ink.stop.copy(alpha = 0.14f))
                    .border(1.dp, Ink.stop.copy(alpha = 0.7f), Card)
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Text("DAY LOCKED", style = MaterialTheme.typography.labelSmall, color = Ink.stop)
                Text(manual.lock!!.reason, style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold), color = Ink.stop)
            }
        }
        val d = ui.decision
        if (d != null) {
            DecisionHero(d, ui.now)
            if (d.state == DayState.GO || d.state == DayState.IN_TRADE || (d.state == DayState.MISSED && d.go != null)) LevelsGrid(d, ui.now)
            ui.openTrade?.let { OpenTradeBanner(it, onOpenTrades) }
            ActionRow(d, ui.goSkippedBarAt, onEntered)
        }
        if (ui.panelGos.isNotEmpty()) PanelGosCard(ui.panelGos, ui.decision, ui.firstGo, ui.goSkippedBarAt, ui.now)
        manual.routine?.let { r -> com.nifty50ops.watch.ui.manual.RoutineCard(r, manual.hope) { com.nifty50ops.watch.data.WatchRepository.setHope(ctx, it) } }
        PeerChip(ui.peer)
        MarketCard(ui)
        // the Manual engine's wall map (same card as the Manual screen), under the Nifty card
        manual.snapshot?.let { com.nifty50ops.watch.ui.manual.WallMapCard(it) }
    }
}

private fun stateWord(d: DayDecision) = when (d.state) {
    DayState.GO -> "GO ${d.go?.side ?: ""}"
    DayState.WAITING -> "WAIT"
    DayState.MISSED, DayState.NO_TRADE -> "NO TRADE"
    DayState.IN_TRADE -> "IN TRADE"
    DayState.DONE -> "DONE"
    DayState.NO_DATA -> "NO DATA"
    DayState.PRE -> "PRE-OPEN"
    DayState.CLOSED -> "CLOSED"
}

@Composable
fun DecisionHero(d: DayDecision, now: Long) {
    val tone by animateColorAsState(d.tone.color(), tween(500), label = "tone")
    val pulse = rememberInfiniteTransition(label = "pulse")
    val glow by pulse.animateFloat(0.18f, if (d.state == DayState.GO) 0.42f else 0.24f, infiniteRepeatable(tween(900), RepeatMode.Reverse), label = "glow")
    Box(
        Modifier.fillMaxWidth().clip(Card)
            .background(Brush.verticalGradient(listOf(tone.copy(alpha = glow), Ink.surface)))
            .border(1.dp, tone.copy(alpha = 0.55f), Card)
            .padding(20.dp)
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(8.dp).clip(CircleShape).background(tone))
                Spacer(Modifier.width(8.dp))
                Text("TODAY'S DECISION", style = MaterialTheme.typography.labelSmall, color = Ink.muted)
                Spacer(Modifier.weight(1f))
                Text("as of ${istClock(now, true)} IST", style = MaterialTheme.typography.labelSmall.copy(letterSpacing = 0.sp, fontWeight = FontWeight.Medium), color = Ink.faint)
            }
            // the day this decision is for (the replayed day in replay mode)
            Text(istDayLabel(now), style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold), color = Ink.text.copy(alpha = 0.75f), modifier = Modifier.padding(start = 16.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(stateWord(d), style = MaterialTheme.typography.displaySmall.copy(fontSize = 44.sp), color = tone)
                    val go = d.go
                    val sub = if (d.state == DayState.GO && go != null) "Act by ${istClock(go.validUntil, true)}" else d.title
                    Text(sub, style = MaterialTheme.typography.titleMedium, color = Ink.text)
                }
                d.go?.takeIf { d.state == DayState.GO }?.let { CountdownRing(it.validUntil - now, Plan.GO_VALID_MS, tone) }
            }
            Spacer(Modifier.height(4.dp))
            heroLines(d).forEach { line ->
                Row(verticalAlignment = Alignment.Top) {
                    Text("•", color = tone, modifier = Modifier.padding(end = 8.dp))
                    Text(line, style = MaterialTheme.typography.bodyMedium, color = Ink.text.copy(alpha = 0.86f))
                }
            }
        }
    }
}

/** The grid below shows the levels and the chase limit; the hero keeps the instructions. */
private fun heroLines(d: DayDecision): List<String> {
    if (d.state != DayState.GO && d.state != DayState.IN_TRADE) return d.lines
    return d.lines.filterNot { it.contains(" · entry ") || it.contains(" · stop ") || it.startsWith("Enter only if") }
}

@Composable
fun CountdownRing(msLeft: Long, totalMs: Long, tone: Color) {
    val left = msLeft.coerceAtLeast(0)
    val frac = (left.toFloat() / totalMs).coerceIn(0f, 1f)
    val ring = if (left < 60_000) Ink.warn else tone
    Box(Modifier.size(96.dp), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(96.dp)) {
            val w = 9.dp.toPx()
            drawArc(Ink.line, 0f, 360f, false, style = Stroke(w), topLeft = Offset(w / 2, w / 2), size = Size(size.width - w, size.height - w))
            drawArc(ring, -90f, 360f * frac, false, style = Stroke(w, cap = StrokeCap.Round), topLeft = Offset(w / 2, w / 2), size = Size(size.width - w, size.height - w))
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text("${left / 60_000}:${((left % 60_000) / 1000).toString().padStart(2, '0')}", style = Numbers.copy(fontSize = 24.sp, fontWeight = FontWeight.Black), color = ring)
            Text("TO ACT", style = MaterialTheme.typography.labelSmall.copy(fontSize = 9.sp), color = Ink.muted)
        }
    }
}

@Composable
private fun Level(label: String, value: String, color: Color, sub: String? = null, modifier: Modifier = Modifier) {
    Column(modifier.clip(RoundedCornerShape(16.dp)).background(Ink.surface2).padding(14.dp)) {
        Text(label, style = MaterialTheme.typography.labelSmall, color = Ink.muted)
        Text(value, style = Numbers.copy(fontSize = 26.sp, fontWeight = FontWeight.Bold), color = color)
        if (sub != null) Text(sub, style = MaterialTheme.typography.bodySmall, color = Ink.faint)
    }
}

@Composable
fun LevelsGrid(d: DayDecision, now: Long) {
    val t = d.ticket
    val g = d.go
    val side = t?.side ?: g?.side ?: return
    val entry = t?.entry ?: g?.entry
    val stop = t?.stop ?: g?.stop
    val target = t?.target ?: g?.target
    val sign = if (side == Side.LONG) 1 else -1
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Level("ENTRY", fmtIn(entry), Ink.text, if (g != null && t == null) "${side.name} off ${fmtIn(g.wall)}" else side.name, Modifier.weight(1f))
            Level("STOP", fmtIn(stop), Ink.stop, if (entry != null && stop != null) "risk ${num(Math.abs(entry - stop).let { Math.round(it * 10) / 10.0 })} pts" else null, Modifier.weight(1f))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Level("TARGET", fmtIn(target), Ink.go, if (entry != null && target != null) "+${num(Math.abs(target - entry).let { Math.round(it * 10) / 10.0 })} pts" else null, Modifier.weight(1f))
            if (d.state == DayState.GO && g != null) {
                Level("ENTER ONLY IF", "${if (sign > 0) "≤" else "≥"} ${fmtIn(g.chaseLimit)}", Ink.warn, "until ${istClock(g.validUntil, true)}", Modifier.weight(1f))
            } else {
                val exitAt = if (t != null) (if (d.onPlan == true && g != null) g.timeExitAt else t.loggedAt + Plan.TIME_EXIT_MS) else g?.timeExitAt
                Level("TIME EXIT", exitAt?.let { istClock(it) } ?: "?", if (exitAt != null && now >= exitAt) Ink.warn else Ink.done, "if neither is hit", Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun OpenTradeBanner(trade: TradeRecord, onClick: () -> Unit) {
    val livePts = trade.livePts
    val color = when {
        livePts == null -> Ink.done
        livePts > 0 -> Ink.go
        livePts < 0 -> Ink.stop
        else -> Ink.text
    }
    val ptsLabel = livePts?.let { "${TradeLog.signed(it)} pts" } ?: "live"
    Row(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(color.copy(alpha = 0.12f))
            .border(1.dp, color.copy(alpha = 0.55f), RoundedCornerShape(14.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(Modifier.size(8.dp).clip(CircleShape).background(color))
        Spacer(Modifier.width(10.dp))
        Text(
            "Open trade · $ptsLabel · ${trade.heldMin} min",
            style = Numbers.copy(fontSize = 14.sp, fontWeight = FontWeight.Bold),
            color = color,
            modifier = Modifier.weight(1f)
        )
        Text("View →", style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.SemiBold), color = Ink.text)
    }
}

@Composable
fun ActionRow(d: DayDecision, goSkippedBarAt: Long? = null, onEntered: () -> Unit) {
    val skipped = d.go?.let { goSkippedBarAt == it.barAt } == true && d.ticket == null
    when {
        skipped -> {
            Column(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp))
                    .background(Ink.surface2)
                    .border(1.dp, Ink.done.copy(alpha = 0.45f), RoundedCornerShape(14.dp))
                    .padding(14.dp)
            ) {
                Text("Skipped · following the plan", color = Ink.done, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                Text("One choice per GO. Recorded for today's paper twin.", color = Ink.muted, style = MaterialTheme.typography.bodySmall)
            }
        }
        d.state == DayState.GO -> Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Button(onClick = onEntered, colors = ButtonDefaults.buttonColors(containerColor = Ink.go), shape = RoundedCornerShape(14.dp), modifier = Modifier.weight(1f).height(54.dp)) {
                Text("I entered", fontWeight = FontWeight.Bold, fontSize = 16.sp)
            }
            OutlinedButton(onClick = { WatchRepository.skipGo() }, shape = RoundedCornerShape(14.dp), modifier = Modifier.weight(1f).height(54.dp)) {
                Text("Skip", color = Ink.text, fontWeight = FontWeight.SemiBold, fontSize = 16.sp)
            }
        }
        d.state == DayState.IN_TRADE -> OutlinedButton(onClick = { WatchRepository.closeTrade() }, shape = RoundedCornerShape(14.dp), modifier = Modifier.fillMaxWidth().height(50.dp)) {
            Text("I'm out · close the trade", color = Ink.text, fontWeight = FontWeight.SemiBold)
        }
        else -> {}
    }
}

@Composable
fun MarketCard(ui: WatchUi) {
    Column(Modifier.fillMaxWidth().clip(Card).background(Ink.surface).border(1.dp, Ink.line, Card).padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(verticalAlignment = Alignment.Bottom) {
            Column(Modifier.weight(1f)) {
                Text("NIFTY 50", style = MaterialTheme.typography.labelSmall, color = Ink.muted)
                Text(ui.spot?.let { "%,.2f".format(it) } ?: "—", style = Numbers.copy(fontSize = 30.sp, fontWeight = FontWeight.Bold), color = Ink.text)
            }
            val chg = if (ui.spot != null && ui.open != null) ui.spot - ui.open else null
            if (chg != null) {
                Text("${if (chg >= 0) "▲" else "▼"} ${"%.1f".format(Math.abs(chg))} vs open", style = Numbers.copy(fontSize = 14.sp), color = if (chg >= 0) Ink.up else Ink.down, modifier = Modifier.padding(bottom = 6.dp))
            }
        }
        Sparkline(ui)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            WallChip("FLOOR · PUTS", ui.walls?.floor, ui.walls?.floorOIChangePct, Ink.up, Modifier.weight(1f))
            WallChip("CEILING · CALLS", ui.walls?.ceiling, ui.walls?.ceilingOIChangePct, Ink.down, Modifier.weight(1f))
        }
        val age = ui.decision?.dataAgeSec
        Text(
            "${ui.ticksToday} readings today" + (age?.let { " · last ${it}s ago" } ?: ""),
            style = MaterialTheme.typography.bodySmall, color = if ((age ?: 0) > 90) Ink.warn else Ink.faint
        )
    }
}

@Composable
private fun WallChip(label: String, strike: Double?, chg: Double?, color: Color, modifier: Modifier) {
    Column(modifier.clip(RoundedCornerShape(14.dp)).background(Ink.surface2).padding(12.dp)) {
        Text(label, style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp), color = Ink.muted)
        Row(verticalAlignment = Alignment.Bottom) {
            Text(strike?.let { fmtIn(it) } ?: "—", style = Numbers.copy(fontSize = 20.sp, fontWeight = FontWeight.Bold), color = color)
            Spacer(Modifier.width(8.dp))
            if (chg != null) Text("${if (chg > 0) "+" else ""}${num(chg)}%", style = Numbers.copy(fontSize = 12.sp), color = if (chg >= 0) Ink.text.copy(alpha = 0.7f) else Ink.warn, modifier = Modifier.padding(bottom = 3.dp))
        }
        Text(if (chg == null) "writers ?" else if (chg >= 0) "writers adding" else "writers leaving", style = MaterialTheme.typography.bodySmall, color = Ink.faint)
    }
}

/** 1-min closes with the floor/ceiling and today's GO levels drawn across. */
@Composable
fun Sparkline(ui: WatchUi) {
    val pts = ui.sparkline
    val g = ui.firstGo
    Canvas(Modifier.fillMaxWidth().height(120.dp)) {
        if (pts.size < 2) return@Canvas
        val levels = listOfNotNull(ui.walls?.floor, ui.walls?.ceiling, g?.stop, g?.target)
        val lo = (pts + levels).min() - 5
        val hi = (pts + levels).max() + 5
        val y = { v: Double -> (size.height * (1 - (v - lo) / (hi - lo))).toFloat() }
        val dx = size.width / (pts.size - 1)
        val dash = PathEffect.dashPathEffect(floatArrayOf(10f, 8f))
        ui.walls?.floor?.let { drawLine(Ink.up.copy(alpha = 0.6f), Offset(0f, y(it)), Offset(size.width, y(it)), 2f, pathEffect = dash) }
        ui.walls?.ceiling?.let { drawLine(Ink.down.copy(alpha = 0.6f), Offset(0f, y(it)), Offset(size.width, y(it)), 2f, pathEffect = dash) }
        if (g != null) {
            drawLine(Ink.stop.copy(alpha = 0.8f), Offset(0f, y(g.stop)), Offset(size.width, y(g.stop)), 1.5f)
            drawLine(Ink.go.copy(alpha = 0.8f), Offset(0f, y(g.target)), Offset(size.width, y(g.target)), 1.5f)
        }
        val path = Path()
        pts.forEachIndexed { i, v -> if (i == 0) path.moveTo(0f, y(v)) else path.lineTo(i * dx, y(v)) }
        val fill = Path().apply { addPath(path); lineTo(size.width, size.height); lineTo(0f, size.height); close() }
        drawPath(fill, Brush.verticalGradient(listOf(Ink.done.copy(alpha = 0.22f), Color.Transparent)))
        drawPath(path, Ink.done, style = Stroke(3f, cap = StrokeCap.Round))
        drawCircle(Ink.done, 6f, Offset((pts.size - 1) * dx, y(pts.last())))
    }
}

@Composable
fun ReplayCard(ui: WatchUi) {
    val ctx = LocalContext.current
    val r = ui.mode as? WatchUi.Mode.Replay
    Column(Modifier.fillMaxWidth().clip(Card).background(Ink.surface).border(1.dp, Ink.line, Card).padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("REPLAY A RECORDED DAY", style = MaterialTheme.typography.labelSmall, color = Ink.muted)
        Text("Practice the plan on real sessions. The engine is the same one that will watch live.", style = MaterialTheme.typography.bodySmall, color = Ink.faint)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            WatchRepository.replayDays.forEach { day ->
                Chip(day.substring(5), selected = r?.day == day) { WatchRepository.startReplay(ctx, day) }
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            listOf(1, 10, 30, 120).forEach { s -> Chip("${s}×", selected = r?.speed == s) { WatchRepository.setSpeed(s) } }
            Spacer(Modifier.weight(1f))
            Chip("Jump to GO", selected = false) { WatchRepository.startReplay(ctx, r?.day ?: WatchRepository.replayDays.first(), 1, jumpToGo = true) }
        }
        if (r != null) {
            LinearProgressIndicator(progress = { r.progress }, modifier = Modifier.fillMaxWidth().height(4.dp).clip(CircleShape), color = Ink.done, trackColor = Ink.line)
            Row {
                Text(if (r.finished) "Finished" else "Playing ${r.day} · ${if (r.speed == 999) "fast-forward" else "${r.speed}×"}", style = MaterialTheme.typography.bodySmall, color = Ink.muted, modifier = Modifier.weight(1f))
                Text("Stop", color = Ink.stop, style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Bold), modifier = Modifier.clip(RoundedCornerShape(8.dp)).clickableNoRipple { WatchRepository.stopReplay() }.padding(4.dp))
            }
        }
    }
}

@Composable
fun Chip(text: String, selected: Boolean, onClick: () -> Unit) {
    Text(
        text,
        textAlign = TextAlign.Center,
        style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.SemiBold),
        color = if (selected) Ink.bg else Ink.text,
        modifier = Modifier.clip(RoundedCornerShape(10.dp))
            .background(if (selected) Ink.done else Ink.surface2)
            .clickableNoRipple(onClick)
            .padding(horizontal = 12.dp, vertical = 8.dp)
    )
}

/**
 * The Mac's presence (device sync): live / offline since HH:MM IST / not seen today.
 * Hidden when sync is not configured on this phone.
 */
@Composable
fun PeerChip(peer: com.nifty50ops.watch.data.PeerStatus?, modifier: Modifier = Modifier) {
    if (peer == null || !peer.configured) return
    val (text, color) = when {
        peer.live -> "Mac live ✅ · in sync" to Ink.go
        peer.offlineSinceIst != null -> "Mac offline since ${peer.offlineSinceIst} · this phone watches alone" to Ink.warn
        else -> "Mac not seen today · this phone watches alone" to Ink.muted
    }
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(8.dp).clip(CircleShape).background(color))
        Spacer(Modifier.width(8.dp))
        Text(text, style = MaterialTheme.typography.bodySmall, color = color)
    }
}

/** Every GO the Manual panel gave today, for the record: only the first GO is the plan's trade. */
@Composable
private fun PanelGosCard(gos: List<FirstGo>, d: DayDecision?, first: FirstGo?, skippedBarAt: Long?, now: Long) {
    Column(Modifier.fillMaxWidth().clip(Card).background(Ink.surface).border(1.dp, Ink.line, Card).padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("PANEL GO SIGNALS TODAY · ${gos.size}", style = MaterialTheme.typography.labelSmall, color = Ink.muted)
        Text("Only the first GO is the plan's trade. Later ones are for the record: don't take them.", style = MaterialTheme.typography.bodySmall, color = Ink.faint)
        gos.asReversed().forEach { g ->
            val liveNow = d?.state == DayState.GO && d.go?.barAt == g.barAt && d.ticket == null && skippedBarAt != g.barAt
            val isFirst = first?.barAt == g.barAt
            val status = com.nifty50ops.watch.engine.manual.PanelGos.status(g, first, d, skippedBarAt, now)
            val color = if (g.side == Side.LONG) Ink.go else Ink.stop
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(if (liveNow) color.copy(alpha = 0.14f) else Ink.surface2).padding(12.dp)) {
                Text("${istClock(g.confirmedAt)}  ${g.side} off ${fmtIn(g.wall)}", style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold), color = if (isFirst) color else color.copy(alpha = 0.55f))
                Text(status, style = MaterialTheme.typography.labelSmall, color = if (liveNow) color else Ink.faint)
                Text("entry ${fmtIn(g.entry)} · stop ${fmtIn(g.stop)} · target ${fmtIn(g.target)} · chase limit ${fmtIn(g.chaseLimit)}", style = MaterialTheme.typography.bodySmall, color = Ink.text.copy(alpha = if (liveNow) 0.9f else 0.5f))
            }
        }
    }
}
