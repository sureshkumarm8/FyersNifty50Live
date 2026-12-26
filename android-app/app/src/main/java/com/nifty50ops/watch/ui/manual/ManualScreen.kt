package com.nifty50ops.watch.ui.manual

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nifty50ops.watch.data.WatchRepository
import com.nifty50ops.watch.engine.SetupEvent
import com.nifty50ops.watch.engine.SetupPlan
import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.Stage
import com.nifty50ops.watch.engine.fmtIn
import com.nifty50ops.watch.engine.istClock
import com.nifty50ops.watch.engine.manual.ContextResult
import com.nifty50ops.watch.engine.manual.DEFAULT_CHARGES
import com.nifty50ops.watch.engine.manual.DecisionCheck
import com.nifty50ops.watch.engine.manual.GateResult
import com.nifty50ops.watch.engine.manual.ManualEngine
import com.nifty50ops.watch.engine.manual.ManualSnapshot
import com.nifty50ops.watch.engine.manual.OiWindow
import com.nifty50ops.watch.engine.manual.OnTrack
import com.nifty50ops.watch.engine.manual.Product
import com.nifty50ops.watch.engine.manual.SideDecision
import com.nifty50ops.watch.engine.manual.TicketInput
import com.nifty50ops.watch.engine.manual.TicketResult
import com.nifty50ops.watch.engine.manual.Verdict
import com.nifty50ops.watch.engine.manual.Bias
import com.nifty50ops.watch.engine.manual.PreTradeRoutine
import com.nifty50ops.watch.engine.manual.PreTradeState
import com.nifty50ops.watch.engine.manual.RoutinePhase
import com.nifty50ops.watch.engine.manual.Scenario
import com.nifty50ops.watch.engine.num
import com.nifty50ops.watch.ui.Chip
import com.nifty50ops.watch.ui.theme.Ink
import com.nifty50ops.watch.ui.theme.Numbers

/**
 * NATIVE MANUAL SCREEN — the web Manual tab on the phone, from the phone's own feed (no Mac needed):
 * decision · wall map · LONG/SHORT setups · on track? · plan the trade · trail/stop guard · journal.
 * Everything comes from ManualEngine (golden-identical to the web's TypeScript); this file only draws.
 */
private val Card = RoundedCornerShape(20.dp)

fun toneColor(tone: String): Color = when (tone) {
    "emerald" -> Ink.go; "amber" -> Ink.warn; "rose" -> Ink.stop; "sky" -> Ink.done; "violet" -> Color(0xFFA78BFA); else -> Ink.wait
}

@Composable
fun ManualScreen(
    ui: WatchRepository.ManualUi,
    onTicket: (TicketInput, TicketResult, GateResult, String?, ContextResult?) -> Unit,
    onOpenJournal: () -> Unit,
    modifier: Modifier = Modifier
) {
    Column(modifier.verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        if (ui.practice) Banner("Practice: a replayed day. Tickets here are not journaled.", Ink.done)
        val s = ui.snapshot
        if (s == null) {
            CardBox { Text("MANUAL", style = MaterialTheme.typography.labelSmall, color = Ink.muted); Text("Waiting for market data", style = MaterialTheme.typography.titleMedium, color = Ink.text)
                Text("The Manual read starts with the first OI ladder of the session (or a replay).", style = MaterialTheme.typography.bodySmall, color = Ink.faint) }
        } else {
            DecisionCard(s)
            WallMapCard(s)
            SetupCard(s.long.decision)
            SetupCard(s.short.decision)
        }
        ui.onTrack?.let { OnTrackCard(it) }
        if (s != null) PlanTradeCard(ui, s, onTicket)
        if (ui.watched != null || ui.lock?.locked == true) TrailCard(ui)
        Button(onClick = onOpenJournal, colors = ButtonDefaults.buttonColors(containerColor = Ink.surface2), shape = RoundedCornerShape(14.dp), modifier = Modifier.fillMaxWidth().height(52.dp)) {
            Text("Journal · paste Kite's executed orders", color = Ink.text, fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
private fun CardBox(border: Color = Ink.line, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth().clip(Card).background(Ink.surface).border(1.dp, border, Card).padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { content() }
}

@Composable
private fun Banner(text: String, color: Color) {
    Text(text, color = color, style = MaterialTheme.typography.bodySmall, modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(color.copy(alpha = 0.12f)).padding(10.dp))
}

@Composable
private fun Levels(p: SetupPlan) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf("ENTRY" to (p.entry to Ink.text), "STOP" to (p.stop to Ink.stop), "TARGET" to (p.target to Ink.go)).forEach { (label, v) ->
            Column(Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(Ink.surface2).padding(10.dp)) {
                Text(label, style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp), color = Ink.muted)
                Text(fmtIn(v.first), style = Numbers.copy(fontSize = 18.sp, fontWeight = FontWeight.Bold), color = v.second)
            }
        }
    }
}

@Composable
private fun DecisionCard(s: ManualSnapshot) {
    val c = toneColor(s.word.tone)
    CardBox(c.copy(alpha = 0.55f)) {
        Text("MANUAL · WHAT YOUR SYSTEM SEES", style = MaterialTheme.typography.labelSmall, color = Ink.muted)
        Text(s.word.word, style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Black), color = c)
        Text(s.word.line, style = MaterialTheme.typography.bodyMedium, color = Ink.text.copy(alpha = 0.9f))
        s.word.plan?.let { Levels(it) }
        Text("Nifty ${fmtIn(s.spot)} · floor ${s.walls.floor?.let { fmtIn(it) } ?: "—"} · ceiling ${s.walls.ceiling?.let { fmtIn(it) } ?: "—"} · as of ${istClock(s.now)}",
            style = MaterialTheme.typography.bodySmall, color = Ink.faint)
    }
}

/** Today's 1-min closes with floor/ceiling steps and setup markers, then the per-strike OI for a window. */
@Composable
fun WallMapCard(s: ManualSnapshot) {
    var window by rememberSaveable { mutableStateOf(OiWindow.M5) }
    CardBox {
        Text("WALL MAP", style = MaterialTheme.typography.labelSmall, color = Ink.muted)
        val rows = s.rows.takeLast(150)
        if (rows.size < 2) Text("Building the chart…", style = MaterialTheme.typography.bodySmall, color = Ink.faint)
        else Canvas(Modifier.fillMaxWidth().height(170.dp)) {
            // y range: bars, plus a wall within 60 pts of them (wallHistory.ts yDomain)
            var lo = rows.minOf { it.l }; var hi = rows.maxOf { it.h }
            val loB = lo; val hiB = hi
            for (r in rows) for (w in listOfNotNull(r.floor, r.ceiling)) { if (w < lo && loB - w <= 60) lo = w; if (w > hi && w - hiB <= 60) hi = w }
            lo -= 6; hi += 6
            val y = { v: Double -> (size.height * (1 - (v - lo) / (hi - lo))).toFloat() }
            val dx = size.width / (rows.size - 1)
            fun steps(get: (com.nifty50ops.watch.engine.manual.WallHistoryRow) -> Double?, color: Color) {
                var prev: Offset? = null
                rows.forEachIndexed { i, r ->
                    val v = get(r); if (v == null || v < lo || v > hi) { prev = null; return@forEachIndexed }
                    val p = Offset(i * dx, y(v))
                    prev?.let { q -> drawLine(color, q, Offset(p.x, q.y), 3f); drawLine(color, Offset(p.x, q.y), p, 3f) }
                    prev = p
                }
            }
            steps({ it.floor }, Ink.up.copy(alpha = 0.7f))
            steps({ it.ceiling }, Ink.down.copy(alpha = 0.7f))
            val path = Path()
            rows.forEachIndexed { i, r -> if (i == 0) path.moveTo(0f, y(r.c)) else path.lineTo(i * dx, y(r.c)) }
            drawPath(path, Ink.done, style = Stroke(3f, cap = StrokeCap.Round))
            rows.forEachIndexed { i, r ->
                for (e in r.events) {
                    val at = Offset(i * dx, y(e.spot))
                    when (e.stage) {
                        Stage.CONFIRMED -> {
                            val allowed = r.verdicts?.get(e.side)?.allowed == true
                            if (allowed) drawCircle(Ink.go, 9f, at) else drawCircle(Ink.muted, 8f, at, style = Stroke(3f))
                        }
                        Stage.FAILED -> { drawLine(Ink.stop, Offset(at.x - 7, at.y - 7), Offset(at.x + 7, at.y + 7), 4f); drawLine(Ink.stop, Offset(at.x - 7, at.y + 7), Offset(at.x + 7, at.y - 7), 4f) }
                        else -> {}
                    }
                }
            }
        }
        Text(androidx.compose.ui.text.buildAnnotatedString {
            append("● GO confirmation  ○ blocked  ✕ wall failed  ")
            withStyle(androidx.compose.ui.text.SpanStyle(color = Ink.up)) { append("▬ floor") }
            append("  ")
            withStyle(androidx.compose.ui.text.SpanStyle(color = Ink.down)) { append("▬ ceiling") }
        }, style = MaterialTheme.typography.bodySmall.copy(fontSize = 10.sp), color = Ink.faint)
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { OiWindow.entries.filter { it != OiWindow.M30 }.forEach { w -> Chip(w.label, w == window) { window = w } } }
        val oi = s.oi[window]
        if (oi == null || oi.rows.isEmpty()) Text("No OI ladder yet.", style = MaterialTheme.typography.bodySmall, color = Ink.faint)
        else {
            val near = oi.rows.filter { Math.abs(it.strike - s.spot) <= 300 }.sortedByDescending { it.strike }
            val max = near.maxOf { maxOf(it.putOI, it.callOI) }.coerceAtLeast(1.0)
            Text(oi.thenT?.let { "Change since ${istClock(it)} (lakh)" } ?: "No earlier ladder for this window", style = MaterialTheme.typography.bodySmall, color = Ink.faint)
            near.forEach { r -> OiLine(r, max, r.strike == s.walls.floor, r.strike == s.walls.ceiling, Math.abs(r.strike - s.spot) < 25) }
        }
    }
}

@Composable
private fun OiLine(r: com.nifty50ops.watch.engine.manual.OiChangeRow, max: Double, floor: Boolean, ceiling: Boolean, atm: Boolean) {
    fun delta(now: Double, then: Double?) = then?.let { val d = Math.round((now - it) / 1e4) / 10.0; "${if (d > 0) "+" else ""}${num(d)}" } ?: ""
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().height(20.dp)) {
        Text(delta(r.putOI, r.putThen), style = Numbers.copy(fontSize = 10.sp), color = if ((r.putThen ?: r.putOI) <= r.putOI) Ink.up else Ink.warn, modifier = Modifier.width(40.dp))
        Box(Modifier.weight(1f).fillMaxHeight(), contentAlignment = Alignment.CenterEnd) {
            Box(Modifier.fillMaxWidth((r.putOI / max).toFloat().coerceIn(0f, 1f)).height(12.dp).clip(RoundedCornerShape(3.dp)).background(Ink.up.copy(alpha = if (floor) 0.95f else 0.45f)))
        }
        Text(num(r.strike), style = Numbers.copy(fontSize = 11.sp, fontWeight = if (floor || ceiling || atm) FontWeight.Black else FontWeight.Medium),
            color = if (floor) Ink.up else if (ceiling) Ink.down else if (atm) Ink.text else Ink.muted, modifier = Modifier.width(58.dp).padding(horizontal = 6.dp))
        Box(Modifier.weight(1f).fillMaxHeight(), contentAlignment = Alignment.CenterStart) {
            Box(Modifier.fillMaxWidth((r.callOI / max).toFloat().coerceIn(0f, 1f)).height(12.dp).clip(RoundedCornerShape(3.dp)).background(Ink.down.copy(alpha = if (ceiling) 0.95f else 0.45f)))
        }
        Text(delta(r.callOI, r.callThen), style = Numbers.copy(fontSize = 10.sp), color = if ((r.callThen ?: r.callOI) <= r.callOI) Ink.down else Ink.warn, modifier = Modifier.width(40.dp).padding(start = 4.dp))
    }
}

private fun verdictColor(v: Verdict) = when (v) { Verdict.GO -> Ink.go; Verdict.READY -> Ink.done; Verdict.WATCH -> Ink.warn; Verdict.AVOID -> Ink.stop; Verdict.NONE -> Ink.faint }

@Composable
private fun SetupCard(d: SideDecision) {
    val vc = verdictColor(d.verdict)
    CardBox(if (d.verdict == Verdict.GO) Ink.go.copy(alpha = 0.6f) else Ink.line) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(if (d.side == Side.LONG) "LONG · OFF THE FLOOR" else "SHORT · OFF THE CEILING", style = MaterialTheme.typography.labelSmall, color = Ink.muted, modifier = Modifier.weight(1f))
            Text(d.verdict.name, style = MaterialTheme.typography.labelSmall, color = vc,
                modifier = Modifier.clip(RoundedCornerShape(8.dp)).background(vc.copy(alpha = 0.15f)).border(1.dp, vc.copy(alpha = 0.6f), RoundedCornerShape(8.dp)).padding(horizontal = 8.dp, vertical = 3.dp))
        }
        Text(d.headline, style = MaterialTheme.typography.titleMedium, color = Ink.text)
        Text(d.sub, style = MaterialTheme.typography.bodySmall, color = Ink.muted)
        Stepper(d.stage, d.verdict)
        d.trigger?.let { Text("Trigger: a 1-min close ${if (d.side == Side.LONG) "above" else "below"} ${fmtIn(it)}${d.distToTrigger?.let { x -> " · ${Math.round(Math.abs(x))} pts ${if (x > 0) "to go" else "through"}" } ?: ""}", style = Numbers.copy(fontSize = 13.sp), color = Ink.done) }
        d.plan?.let { Levels(it) }
        d.checks.forEach { CheckLine(it) }
        d.blockers.forEach { Text("✕ $it", style = MaterialTheme.typography.bodySmall, color = Ink.stop) }
        d.warnings.forEach { Text("! $it", style = MaterialTheme.typography.bodySmall, color = Ink.warn) }
        Text(if (d.dayAligned) "With the day ✓" else "Not with the day", style = MaterialTheme.typography.bodySmall, color = if (d.dayAligned) Ink.go else Ink.faint)
    }
}

@Composable
private fun Stepper(stage: Stage, verdict: Verdict) {
    val steps = listOf(Stage.AT_WALL to "At wall", Stage.STALLING to "Stalling", Stage.TURNING to "Turning", Stage.CONFIRMED to "Confirmed")
    val reached = when { verdict == Verdict.GO || verdict == Verdict.AVOID && stage == Stage.IDLE -> 3; else -> steps.indexOfFirst { it.first == stage } }
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
        steps.forEachIndexed { i, (_, label) ->
            val on = reached >= 0 && i <= reached
            Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.weight(1f)) {
                Box(Modifier.size(12.dp).clip(CircleShape).background(if (on) (if (i == 3) Ink.go else Ink.done) else Ink.line))
                Text(label, style = MaterialTheme.typography.bodySmall.copy(fontSize = 10.sp), color = if (on) Ink.text else Ink.faint)
            }
        }
    }
}

@Composable
private fun CheckLine(c: DecisionCheck) {
    Row(verticalAlignment = Alignment.Top) {
        Text(when (c.ok) { true -> "✓"; false -> "✕"; null -> "·" }, color = when (c.ok) { true -> Ink.go; false -> Ink.stop; null -> Ink.faint }, fontWeight = FontWeight.Bold, modifier = Modifier.width(18.dp))
        Column { Text(c.label, style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold), color = Ink.text); Text(c.detail, style = MaterialTheme.typography.bodySmall.copy(fontSize = 11.sp), color = Ink.faint) }
    }
}

@Composable
private fun OnTrackCard(t: OnTrack) {
    val c = toneColor(t.tone)
    CardBox {
        Text("ON TRACK?", style = MaterialTheme.typography.labelSmall, color = Ink.muted)
        Text(t.verdict, style = MaterialTheme.typography.bodyMedium, color = c)
        if (t.trades > 0) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Win rate ${t.winRate?.let { num(it) } ?: "?"}%", style = Numbers.copy(fontSize = 13.sp), color = Ink.text, modifier = Modifier.width(110.dp))
                Box(Modifier.weight(1f).height(10.dp).clip(CircleShape).background(Ink.line)) {
                    Box(Modifier.fillMaxWidth(((t.winRate ?: 0.0) / 100).toFloat().coerceIn(0f, 1f)).fillMaxHeight().background(c))
                    Box(Modifier.fillMaxWidth(0.75f).fillMaxHeight(), contentAlignment = Alignment.CenterEnd) { Box(Modifier.width(2.dp).fillMaxHeight().background(Ink.text)) }
                }
            }
            Text("${t.trades} trades · ${t.wins} wins · net ₹${fmtIn(t.net)}${if (!t.netComplete) " (some gross)" else ""} · rules kept ${t.rulesPct?.let { num(it) + "%" } ?: "?"} · avg ${t.avgPts?.let { num(it) } ?: "?"} pts",
                style = MaterialTheme.typography.bodySmall, color = Ink.muted)
            if (t.workOn.isNotEmpty()) Text("Work on: ${t.workOn.joinToString(" · ")}", style = MaterialTheme.typography.bodySmall, color = Ink.warn)
        }
    }
}

/** The ticket that checks itself (tradeTicket + entryGate), with a risk/reward bar. */
@Composable
private fun PlanTradeCard(ui: WatchRepository.ManualUi, s: ManualSnapshot, onTicket: (TicketInput, TicketResult, GateResult, String?, ContextResult?) -> Unit) {
    var side by rememberSaveable { mutableStateOf(Side.SHORT) }
    var product by rememberSaveable { mutableStateOf(Product.MIS) }
    var entry by rememberSaveable { mutableStateOf("") }
    var stop by rememberSaveable { mutableStateOf("") }
    var target by rememberSaveable { mutableStateOf("") }
    var premium by rememberSaveable { mutableStateOf("") }
    var ppp by rememberSaveable { mutableStateOf("0.5") }
    var qty by rememberSaveable { mutableStateOf("65") }
    var reason by rememberSaveable { mutableStateOf("") }
    var logged by remember { mutableStateOf(false) }
    val long = side == Side.LONG
    val panel = if (long) s.long else s.short
    val input = entry.toDoubleOrNull()?.let { e ->
        TicketInput(side, product, e, stop.toDoubleOrNull(), target.toDoubleOrNull(),
            nextWall = if (long) s.walls.ceiling else s.walls.floor, supportWall = if (long) s.walls.floor else s.walls.ceiling,
            supportWallOIChangePct = if (long) s.walls.floorOIChangePct else s.walls.ceilingOIChangePct,
            qty = qty.toIntOrNull() ?: 65, premiumPerPoint = ppp.toDoubleOrNull(), premium = premium.toDoubleOrNull(), charges = DEFAULT_CHARGES,
            tradesToday = ui.tradesToday, maxTradesPerDay = 1, plannedPts = 30.0)
    }
    val check = remember(input) { input?.let { runCatching { ManualEngine.checkTicket(it) }.getOrNull() } }
    val events = remember(s.rows) { s.rows.flatMap { it.events } }
    val gate = remember(input, s.now) {
        input?.let {
            val lad = ui.dayTicks.filter { t -> !t.oiLadder.isNullOrEmpty() && t.t <= s.now }
            runCatching { ManualEngine.entryGate(side, s.now, it.entry, it.stop, it.target, panel.context, lad.lastOrNull()?.oiLadder, lad.lastOrNull { t -> t.t <= s.now - 300_000 }?.oiLadder, events) }.getOrNull()
        }
    }
    CardBox {
        Text("PLAN THE TRADE", style = MaterialTheme.typography.labelSmall, color = Ink.muted)
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Chip("LONG", long) { side = Side.LONG; logged = false }; Chip("SHORT", !long) { side = Side.SHORT; logged = false }
            Spacer(Modifier.width(8.dp)); Chip("MIS", product == Product.MIS) { product = Product.MIS }; Chip("NRML", product == Product.NRML) { product = Product.NRML }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Field("Entry", entry, Modifier.weight(1f)) { entry = it; logged = false }; Field("Stop", stop, Modifier.weight(1f)) { stop = it }; Field("Target", target, Modifier.weight(1f)) { target = it } }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Field("Premium ₹", premium, Modifier.weight(1f)) { premium = it }; Field("₹ per pt", ppp, Modifier.weight(1f)) { ppp = it }; Field("Qty", qty, Modifier.weight(1f)) { qty = it } }
        Chip("Quick plan from the last 3 bars", false) {
            val bars = s.rows.takeLast(3).map { it.h to it.l }
            ManualEngine.quickPlan(side, s.spot, bars, if (long) s.walls.ceiling else s.walls.floor)?.let { q -> entry = num(Math.round(q.entry * 10) / 10.0); stop = num(q.stop); target = num(q.target) }
        }
        if (check != null) {
            RiskBar(check)
            check.checks.forEach { c -> Text("${when (c.severity) { "BLOCK" -> "✕"; "WARN" -> "!"; else -> "✓" }} ${c.message}", style = MaterialTheme.typography.bodySmall, color = when (c.severity) { "BLOCK" -> Ink.stop; "WARN" -> Ink.warn; else -> Ink.go }) }
        } else Text("Enter the Nifty entry level (or tap Quick plan).", style = MaterialTheme.typography.bodySmall, color = Ink.faint)
        gate?.items?.forEach { g -> Text("${if (g.severity == "REASON") "⚠" else "!"} ${g.message}", style = MaterialTheme.typography.bodySmall, color = if (g.severity == "REASON") Ink.stop else Ink.warn) }
        PreTradeRoutine.sideWarning(ui.routine, side)?.let { Text("⚠ Pre-trade routine: $it", style = MaterialTheme.typography.bodySmall, color = Ink.warn) }
        if (gate?.needsReason == true) Field("Why take it anyway? (required)", reason, Modifier.fillMaxWidth(), KeyboardType.Text) { reason = it }
        val canLog = input != null && check?.ok == true && gate != null && (!gate.needsReason || reason.isNotBlank()) && ui.lock?.locked != true && !logged
        Button(onClick = { if (canLog) { onTicket(input!!, check!!, gate!!, reason.trim().ifEmpty { null }, panel.context); logged = true } },
            enabled = canLog, colors = ButtonDefaults.buttonColors(containerColor = Ink.go), shape = RoundedCornerShape(14.dp), modifier = Modifier.fillMaxWidth().height(50.dp)) {
            Text(if (logged) "Ticket logged ✓ · alarms watch your levels" else if (ui.lock?.locked == true) "Day closed" else "Log ticket", fontWeight = FontWeight.Bold)
        }
        Text("Place the real order in Paytm Money yourself; this app only reads prices.", style = MaterialTheme.typography.bodySmall.copy(fontSize = 11.sp), color = Ink.faint)
    }
}

@Composable
private fun RiskBar(c: TicketResult) {
    val risk = c.risk ?: return
    val reward = c.reward ?: 0.0
    Row(Modifier.fillMaxWidth().height(14.dp).clip(CircleShape)) {
        Box(Modifier.weight(risk.toFloat().coerceAtLeast(0.1f)).fillMaxHeight().background(Ink.stop.copy(alpha = 0.7f)))
        Box(Modifier.weight(reward.toFloat().coerceAtLeast(0.1f)).fillMaxHeight().background(Ink.go.copy(alpha = 0.7f)))
    }
    Text("risk ${num(risk)} pts · reward ${num(reward)} pts${c.rr?.let { " · R/R ${num(it)}" } ?: ""}" +
        (c.netIfTarget?.let { " · ₹${fmtIn(it)} if target" } ?: "") + (c.netIfStop?.let { " · ₹${fmtIn(it)} if stop" } ?: "") +
        (c.breakEvenWinRate?.let { " · break-even ${num(it)}% wins" } ?: ""), style = Numbers.copy(fontSize = 12.sp), color = Ink.muted)
}

@Composable
private fun Field(label: String, value: String, modifier: Modifier, type: KeyboardType = KeyboardType.Decimal, onChange: (String) -> Unit) {
    OutlinedTextField(value, onChange, label = { Text(label, fontSize = 11.sp) }, singleLine = type != KeyboardType.Text, keyboardOptions = KeyboardOptions(keyboardType = type), modifier = modifier, textStyle = Numbers.copy(fontSize = 15.sp, color = Ink.text))
}

@Composable
private fun TrailCard(ui: WatchRepository.ManualUi) {
    val g = ui.guard
    val c = when (g?.state) { "STOP_HIT" -> Ink.stop; "STOP_TOUCHED" -> Ink.warn; "TIME_CHECK" -> Ink.done; else -> Ink.go }
    CardBox(c.copy(alpha = 0.5f)) {
        Text("YOUR TRADE · STOP GUARD", style = MaterialTheme.typography.labelSmall, color = Ink.muted)
        ui.watched?.let { w -> Text("${w.side.name} · entry ${w.entry?.let { fmtIn(it) } ?: "?"} · stop ${w.stop?.let { fmtIn(it) } ?: "?"} · target ${w.target?.let { fmtIn(it) } ?: "?"}", style = Numbers.copy(fontSize = 14.sp), color = Ink.text) }
        if (g != null && g.message.isNotEmpty()) Text(g.message, style = MaterialTheme.typography.bodyMedium, color = c)
        else if (ui.watched != null) Text("Levels are being watched; the alarm rings at the stop, the target and the time exit.", style = MaterialTheme.typography.bodySmall, color = Ink.muted)
        if (ui.lock?.locked == true) Text(ui.lock.reason, style = MaterialTheme.typography.bodyMedium, color = Ink.stop)
    }
}

@Suppress("unused") private fun events(s: ManualSnapshot): List<SetupEvent> = s.rows.flatMap { it.events }

private fun biasColor(b: Bias) = when (b) { Bias.BULL -> Ink.up; Bias.BEAR -> Ink.down; Bias.NONE -> Ink.faint }

/** TradingJournal/pre-trade-routine.md: watch 09:15–09:20, both scenarios at 09:20, one side (or none) at 09:25. */
@Composable
fun RoutineCard(r: PreTradeState, hope: Bias?, onHope: (Bias) -> Unit) {
    val tone = r.bias?.let(::biasColor) ?: Ink.done
    CardBox(tone.copy(alpha = 0.5f)) {
        Text("PRE-TRADE ROUTINE · ${when (r.phase) { RoutinePhase.PRE_OPEN -> "BEFORE THE OPEN"; RoutinePhase.WATCH -> "09:15–09:20 WATCH"; RoutinePhase.SCENARIOS -> "09:20 SCENARIOS"; RoutinePhase.BIAS -> "09:25 BIAS" }}",
            style = MaterialTheme.typography.labelSmall, color = Ink.muted)
        Text(r.headline, style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Black), color = tone)
        Text(r.line, style = MaterialTheme.typography.bodyMedium, color = Ink.text.copy(alpha = 0.9f))
        r.counter?.let { Banner("⚠ $it", Ink.warn) }
        r.range?.let { g ->
            Text("Open ${fmtIn(g.open)} · 5-min high ${fmtIn(g.high)} · low ${fmtIn(g.low)}${if (g.bars < 5) " (${g.bars} of 5 bars)" else ""}" +
                (g.breadthOpen?.let { " · breadth 09:15 $it" } ?: "") + (g.breadth920?.let { " → 09:20 $it" } ?: ""),
                style = Numbers.copy(fontSize = 12.sp), color = Ink.muted)
        }
        val bull = r.bull; val bear = r.bear; val bias = r.bias
        if (bull != null && bear != null) {
            Text("Floor ${r.floor?.let { fmtIn(it) } ?: "—"}${r.floorPutL?.let { " (${num(it)} L puts)" } ?: ""} · Ceiling ${r.ceiling?.let { fmtIn(it) } ?: "—"}${r.ceilingCallL?.let { " (${num(it)} L calls)" } ?: ""}",
                style = Numbers.copy(fontSize = 12.sp), color = Ink.muted)
            val closed = bias != null && bias != Bias.NONE
            ScenarioBlock(bull, dim = closed && bias != Bias.BULL)
            ScenarioBlock(bear, dim = closed && bias != Bias.BEAR)
            Text("Scenarios are not confirmations. Never enter on one alone.", style = MaterialTheme.typography.bodySmall.copy(fontSize = 11.sp), color = Ink.faint)
            Text("Which one am I hoping for?", style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold), color = Ink.text)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Chip("Bull", hope == Bias.BULL) { onHope(Bias.BULL) }; Chip("Bear", hope == Bias.BEAR) { onHope(Bias.BEAR) }; Chip("Neither", hope == Bias.NONE) { onHope(Bias.NONE) }
            }
            if (hope != null && bias != null && hope != Bias.NONE && bias != hope)
                Text("You hoped ${hope.name}; the routine's side is ${bias.name}. Go with the read, not the hope.", style = MaterialTheme.typography.bodySmall, color = Ink.warn)
        }
        r.reads.forEach { read ->
            Text("${istClock(read.at)} · ${read.bias.name} · ${read.bull} bull / ${read.bear} bear", style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Bold), color = biasColor(read.bias))
            read.checks.forEach { c ->
                Row(verticalAlignment = Alignment.Top) {
                    Text(when (c.lean) { Bias.BULL -> "▲"; Bias.BEAR -> "▼"; Bias.NONE -> "·" }, color = biasColor(c.lean), fontWeight = FontWeight.Bold, modifier = Modifier.width(18.dp))
                    Column { Text(c.label, style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold), color = Ink.text); Text(c.detail, style = MaterialTheme.typography.bodySmall.copy(fontSize = 11.sp), color = Ink.faint) }
                }
            }
        }
    }
}

@Composable
private fun ScenarioBlock(s: Scenario, dim: Boolean) {
    val c = biasColor(s.bias).copy(alpha = if (dim) 0.35f else 1f)
    val text = Ink.text.copy(alpha = if (dim) 0.4f else 0.95f)
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Ink.surface2).padding(10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text("${s.bias.name}${if (dim) " · CLOSED" else ""} · unconfirmed", style = MaterialTheme.typography.labelSmall, color = c)
        Text("If price ${s.ifLine}", style = MaterialTheme.typography.bodySmall, color = text)
        Text("Confirms when: ${s.confirms.joinToString(" · ")}", style = MaterialTheme.typography.bodySmall.copy(fontSize = 11.sp), color = text)
        Text("Invalid if: ${s.invalidLine}", style = MaterialTheme.typography.bodySmall.copy(fontSize = 11.sp), color = Ink.stop.copy(alpha = if (dim) 0.4f else 1f))
        Text("Room: ${s.roomLine}", style = MaterialTheme.typography.bodySmall.copy(fontSize = 11.sp), color = text)
    }
}
