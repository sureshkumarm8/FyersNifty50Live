package com.nifty50ops.watch.ui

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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nifty50ops.watch.data.TradeStore
import com.nifty50ops.watch.data.WatchRepository
import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.fmtIn
import com.nifty50ops.watch.engine.istClock
import com.nifty50ops.watch.engine.num
import com.nifty50ops.watch.engine.r1
import com.nifty50ops.watch.trades.FollowedPlan
import com.nifty50ops.watch.trades.TimelineKind
import com.nifty50ops.watch.trades.TimelineStep
import com.nifty50ops.watch.trades.TradeAlertKind
import com.nifty50ops.watch.trades.TradeLog
import com.nifty50ops.watch.trades.TradeRecord
import com.nifty50ops.watch.trades.TradeResult
import com.nifty50ops.watch.ui.theme.Ink
import com.nifty50ops.watch.ui.theme.Numbers

private val TradeCardShape = RoundedCornerShape(20.dp)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TradesScreen(
    trades: WatchRepository.TradesUi,
    onCloseTrade: () -> Unit,
    onJournalTrade: (day: String, stop: Double?) -> Unit,
    modifier: Modifier = Modifier
) {
    val ctx = LocalContext.current
    val history = remember(trades.day, trades.todayRecords.size, trades.openTrade == null) {
        TradeStore.history(ctx, excludeDay = trades.day.ifEmpty { null })
    }
    var selectedHistory by remember { mutableStateOf<TradeRecord?>(null) }

    Column(
        modifier
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp)
            .padding(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        if (trades.practice) {
            Text(
                "Replay is practice — trades here are kept in memory only and never saved to disk.",
                style = MaterialTheme.typography.bodySmall,
                color = Ink.done,
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(Ink.done.copy(alpha = 0.12f))
                    .padding(10.dp)
            )
        }

        // Open trade card (live)
        trades.openTrade?.let { open ->
            OpenTradeCard(
                trade = open,
                currentSpot = trades.currentSpot,
                guardState = trades.stopGuardState,
                guardMessage = trades.stopGuardMessage,
                onCloseTrade = onCloseTrade
            )
        }

        // Today section
        Text(
            "TODAY${if (trades.day.isNotEmpty()) " · ${trades.day}" else ""}",
            style = MaterialTheme.typography.labelSmall,
            color = Ink.muted
        )
        if (trades.closedToday.isNotEmpty()) {
            trades.closedToday.forEach { rec ->
                ClosedTradeCard(rec, onJournal = if (!trades.practice) ({ onJournalTrade(rec.day, rec.stop) }) else null)
            }
        } else if (trades.openTrade == null) {
            TradeCard {
                Text("No trade logged today", style = MaterialTheme.typography.titleMedium, color = Ink.text)
                Text(
                    "Tap I entered on a GO to start a trade record. Every alert, level, and exit will appear here from entry to exit.",
                    style = MaterialTheme.typography.bodySmall,
                    color = Ink.muted
                )
            }
        }

        // History section
        Text(
            "HISTORY${if (history.isNotEmpty()) " (${history.size})" else ""}",
            style = MaterialTheme.typography.labelSmall,
            color = Ink.muted,
            modifier = Modifier.padding(top = 4.dp)
        )
        if (history.isEmpty()) {
            TradeCard {
                Text("No past trades yet", style = MaterialTheme.typography.titleMedium, color = Ink.text)
                Text(
                    "Completed live trades are stored on this phone day by day (files/trades/<day>.jsonl). Tap any past trade to inspect its full timeline or open it in Journal.",
                    style = MaterialTheme.typography.bodySmall,
                    color = Ink.muted
                )
            }
        } else {
            history.forEach { rec ->
                HistoryRow(rec) { selectedHistory = rec }
            }
        }
    }

    selectedHistory?.let { rec ->
        ModalBottomSheet(
            onDismissRequest = { selectedHistory = null },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = Ink.surface
        ) {
            HistoryDetailSheet(
                trade = rec,
                onDismiss = { selectedHistory = null },
                onJournal = {
                    val day = rec.day
                    val stop = rec.stop
                    selectedHistory = null
                    onJournalTrade(day, stop)
                }
            )
        }
    }
}

@Composable
private fun OpenTradeCard(
    trade: TradeRecord,
    currentSpot: Double?,
    guardState: String?,
    guardMessage: String?,
    onCloseTrade: () -> Unit
) {
    val sign = if (trade.side == Side.LONG) 1.0 else -1.0
    val livePts = trade.livePts
    val ptsColor = when {
        livePts == null -> Ink.muted
        livePts > 0 -> Ink.go
        livePts < 0 -> Ink.stop
        else -> Ink.text
    }
    val stop = trade.stop
    val target = trade.target
    val distStop = if (currentSpot != null && stop != null) r1(sign * (currentSpot - stop)) else null
    val distTarget = if (currentSpot != null && target != null) r1(sign * (target - currentSpot)) else null
    val borderColor = when (guardState) {
        "STOP_HIT" -> Ink.stop
        "STOP_TOUCHED", "TIME_CHECK" -> Ink.warn
        else -> ptsColor.copy(alpha = 0.6f)
    }

    TradeCard(border = borderColor) {
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
            Box(Modifier.size(8.dp).clip(CircleShape).background(ptsColor))
            Spacer(Modifier.width(8.dp))
            Text("OPEN TRADE · ${trade.side.name}", style = MaterialTheme.typography.labelSmall, color = Ink.muted, modifier = Modifier.weight(1f))
            Text(
                "Held ${trade.heldMin} min",
                style = Numbers.copy(fontSize = 12.sp),
                color = Ink.done
            )
        }

        Row(verticalAlignment = Alignment.Bottom, modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.weight(1f)) {
                Text(
                    livePts?.let { "${TradeLog.signed(it)} pts" } ?: "— pts",
                    style = Numbers.copy(fontSize = 32.sp, fontWeight = FontWeight.Black),
                    color = ptsColor
                )
                Text(
                    "Entry ${fmtIn(trade.entry)} · Spot ${currentSpot?.let { fmtIn(it) } ?: "—"}",
                    style = Numbers.copy(fontSize = 12.sp),
                    color = Ink.muted
                )
            }
            GuardBadge(guardState)
        }

        if (!guardMessage.isNullOrBlank() && guardState != null && guardState != "OK") {
            Text(
                guardMessage,
                style = MaterialTheme.typography.bodySmall,
                color = if (guardState == "STOP_HIT") Ink.stop else Ink.warn,
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .background((if (guardState == "STOP_HIT") Ink.stop else Ink.warn).copy(alpha = 0.12f))
                    .padding(horizontal = 10.dp, vertical = 6.dp)
            )
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            LevelBox("ENTRY", fmtIn(trade.entry), Ink.text, null, Modifier.weight(1f))
            LevelBox(
                "STOP",
                fmtIn(trade.stop),
                Ink.stop,
                distStop?.let { if (it <= 0) "hit (${num(it)})" else "${num(it)} pts away" },
                Modifier.weight(1f)
            )
            LevelBox(
                "TARGET",
                fmtIn(trade.target),
                Ink.go,
                distTarget?.let { if (it <= 0) "reached" else "${num(it)} pts away" },
                Modifier.weight(1f)
            )
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            StatChip("MFE", trade.mfe?.let { "${TradeLog.signed(it)} pts" } ?: "—", Ink.go, Modifier.weight(1f))
            StatChip("MAE", trade.mae?.let { "${TradeLog.signed(it)} pts" } ?: "—", Ink.stop, Modifier.weight(1f))
            StatChip("IN", istClock(trade.enteredAt), Ink.text, Modifier.weight(1f))
        }

        PlanFlagRow(trade.followedPlan)

        if (trade.timeline.isNotEmpty()) {
            HorizontalDivider(color = Ink.line, modifier = Modifier.padding(vertical = 2.dp))
            Text("TIMELINE", style = MaterialTheme.typography.labelSmall, color = Ink.muted)
            TimelineList(trade.timeline)
        }

        Spacer(Modifier.height(2.dp))
        OutlinedButton(
            onClick = onCloseTrade,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth().height(50.dp)
        ) {
            Text("I'm out · close the trade", color = Ink.text, fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
private fun ClosedTradeCard(trade: TradeRecord, onJournal: (() -> Unit)?) {
    val resColor = resultColor(trade.result)
    val ptsColor = ptsColor(trade.pts)
    TradeCard(border = resColor.copy(alpha = 0.45f)) {
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
            Text(
                "${trade.side.name} · ${istClock(trade.enteredAt)}→${trade.exitedAt?.let { istClock(it) } ?: "?"}",
                style = Numbers.copy(fontSize = 14.sp, fontWeight = FontWeight.Bold),
                color = Ink.text,
                modifier = Modifier.weight(1f)
            )
            ResultPill(trade.result)
        }

        Row(verticalAlignment = Alignment.Bottom, modifier = Modifier.fillMaxWidth()) {
            Text(
                trade.pts?.let { "${TradeLog.signed(it)} pts" } ?: "— pts",
                style = Numbers.copy(fontSize = 26.sp, fontWeight = FontWeight.Black),
                color = ptsColor,
                modifier = Modifier.weight(1f)
            )
            Text(
                "Held ${trade.heldMin} min",
                style = Numbers.copy(fontSize = 12.sp),
                color = Ink.muted
            )
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            LevelBox("ENTRY", fmtIn(trade.entry), Ink.text, null, Modifier.weight(1f))
            LevelBox("STOP", fmtIn(trade.stop), Ink.stop, null, Modifier.weight(1f))
            LevelBox("TARGET", fmtIn(trade.target), Ink.go, null, Modifier.weight(1f))
            LevelBox("EXIT", fmtIn(trade.exitSpot), resColor, null, Modifier.weight(1f))
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            StatChip("MFE", trade.mfe?.let { "${TradeLog.signed(it)} pts" } ?: "—", Ink.go, Modifier.weight(1f))
            StatChip("MAE", trade.mae?.let { "${TradeLog.signed(it)} pts" } ?: "—", Ink.stop, Modifier.weight(1f))
        }

        PlanFlagRow(trade.followedPlan)

        if (trade.timeline.isNotEmpty()) {
            HorizontalDivider(color = Ink.line, modifier = Modifier.padding(vertical = 2.dp))
            Text("TIMELINE", style = MaterialTheme.typography.labelSmall, color = Ink.muted)
            TimelineList(trade.timeline)
        }

        if (onJournal != null) {
            Spacer(Modifier.height(2.dp))
            Button(
                onClick = onJournal,
                colors = ButtonDefaults.buttonColors(containerColor = Ink.surface2),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth().height(46.dp)
            ) {
                Text("Journal this trade", color = Ink.done, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

@Composable
private fun HistoryRow(trade: TradeRecord, onClick: () -> Unit) {
    val shownPts = trade.pts ?: trade.livePts
    val ptsColor = ptsColor(shownPts)
    Column(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(Ink.surface)
            .border(1.dp, Ink.line, RoundedCornerShape(16.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(trade.day, style = Numbers.copy(fontSize = 14.sp, fontWeight = FontWeight.Bold), color = Ink.text)
                    Text(
                        trade.side.name,
                        style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp),
                        color = if (trade.side == Side.LONG) Ink.up else Ink.down
                    )
                    ResultPill(trade.result)
                }
                Text(
                    "${istClock(trade.enteredAt)}→${trade.exitedAt?.let { istClock(it) } ?: "open"} · ${trade.heldMin} min",
                    style = MaterialTheme.typography.bodySmall,
                    color = Ink.faint
                )
            }
            Text(
                (trade.pts ?: trade.livePts)?.let { "${TradeLog.signed(it)}" } ?: "—",
                style = Numbers.copy(fontSize = 18.sp, fontWeight = FontWeight.Bold),
                color = ptsColor
            )
            Spacer(Modifier.width(4.dp))
            Icon(Icons.Filled.ChevronRight, null, tint = Ink.faint, modifier = Modifier.size(18.dp))
        }
        PlanFlagRow(trade.followedPlan)
    }
}

@Composable
private fun HistoryDetailSheet(trade: TradeRecord, onDismiss: () -> Unit, onJournal: () -> Unit) {
    Column(
        Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp)
            .padding(bottom = 32.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.weight(1f)) {
                Text("${trade.day} · ${trade.side.name}", style = MaterialTheme.typography.headlineSmall, color = Ink.text)
                Text(
                    "${istClock(trade.enteredAt)} → ${trade.exitedAt?.let { istClock(it) } ?: "open"} · ${trade.heldMin} min",
                    style = MaterialTheme.typography.bodySmall,
                    color = Ink.muted
                )
            }
            IconButton(onClick = onDismiss) { Icon(Icons.Filled.Close, "Close", tint = Ink.muted) }
        }

        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(
                (trade.pts ?: trade.livePts)?.let { "${TradeLog.signed(it)} pts" } ?: "— pts",
                style = Numbers.copy(fontSize = 28.sp, fontWeight = FontWeight.Black),
                color = ptsColor(trade.pts ?: trade.livePts)
            )
            ResultPill(trade.result)
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            LevelBox("ENTRY", fmtIn(trade.entry), Ink.text, null, Modifier.weight(1f))
            LevelBox("STOP", fmtIn(trade.stop), Ink.stop, null, Modifier.weight(1f))
            LevelBox("TARGET", fmtIn(trade.target), Ink.go, null, Modifier.weight(1f))
            LevelBox("EXIT", fmtIn(trade.exitSpot), resultColor(trade.result), null, Modifier.weight(1f))
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            StatChip("MFE", trade.mfe?.let { "${TradeLog.signed(it)} pts" } ?: "—", Ink.go, Modifier.weight(1f))
            StatChip("MAE", trade.mae?.let { "${TradeLog.signed(it)} pts" } ?: "—", Ink.stop, Modifier.weight(1f))
        }

        PlanFlagRow(trade.followedPlan)

        if (trade.timeline.isNotEmpty()) {
            HorizontalDivider(color = Ink.line)
            Text("TIMELINE", style = MaterialTheme.typography.labelSmall, color = Ink.muted)
            TimelineList(trade.timeline)
        }

        Spacer(Modifier.height(4.dp))
        Button(
            onClick = onJournal,
            colors = ButtonDefaults.buttonColors(containerColor = Ink.go),
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth().height(50.dp)
        ) {
            Text("Journal this trade", fontWeight = FontWeight.Bold, fontSize = 15.sp)
        }
    }
}

@Composable
private fun TimelineList(steps: List<TimelineStep>) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        steps.forEach { step ->
            val dotColor = timelineColor(step)
            Row(verticalAlignment = Alignment.Top, modifier = Modifier.fillMaxWidth()) {
                Text(
                    istClock(step.at),
                    style = Numbers.copy(fontSize = 12.sp),
                    color = Ink.muted,
                    modifier = Modifier.width(46.dp).padding(top = 1.dp)
                )
                Box(
                    Modifier
                        .padding(top = 5.dp)
                        .size(8.dp)
                        .clip(CircleShape)
                        .background(dotColor)
                )
                Spacer(Modifier.width(10.dp))
                Column(Modifier.weight(1f)) {
                    Text(
                        step.label,
                        style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Bold),
                        color = dotColor
                    )
                    if (step.text.isNotBlank()) {
                        Text(step.text, style = MaterialTheme.typography.bodySmall, color = Ink.text.copy(alpha = 0.85f))
                    }
                }
            }
        }
    }
}

@Composable
private fun PlanFlagRow(plan: FollowedPlan) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        when (plan.inWindow) {
            true -> FlagPill("3-min window", Ink.go)
            false -> FlagPill("Late / off-plan", Ink.warn)
            null -> Unit
        }
        when (plan.stopKept) {
            true -> FlagPill("Stop kept", Ink.go)
            false -> FlagPill("Stop slipped >8", Ink.stop)
            null -> Unit
        }
        FlagPill(if (plan.oneTradeADay) "1/day" else "Multi-trade", if (plan.oneTradeADay) Ink.done else Ink.warn)
    }
}

@Composable
private fun FlagPill(text: String, color: Color) {
    Text(
        text,
        style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp, letterSpacing = 0.3.sp),
        color = color,
        modifier = Modifier
            .clip(RoundedCornerShape(6.dp))
            .background(color.copy(alpha = 0.14f))
            .border(1.dp, color.copy(alpha = 0.45f), RoundedCornerShape(6.dp))
            .padding(horizontal = 7.dp, vertical = 3.dp)
    )
}

@Composable
private fun ResultPill(result: TradeResult) {
    val c = resultColor(result)
    Text(
        result.name,
        style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp, letterSpacing = 0.5.sp),
        color = c,
        modifier = Modifier
            .clip(RoundedCornerShape(6.dp))
            .background(c.copy(alpha = 0.14f))
            .border(1.dp, c.copy(alpha = 0.5f), RoundedCornerShape(6.dp))
            .padding(horizontal = 7.dp, vertical = 2.dp)
    )
}

@Composable
private fun GuardBadge(state: String?) {
    val (label, color) = when (state) {
        "STOP_HIT" -> "STOP HIT" to Ink.stop
        "STOP_TOUCHED" -> "STOP TOUCHED" to Ink.warn
        "TIME_CHECK" -> "TIME CHECK" to Ink.warn
        "OK", null -> "GUARD OK" to Ink.go
        else -> state to Ink.muted
    }
    Text(
        label,
        style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp, letterSpacing = 0.4.sp),
        color = color,
        modifier = Modifier
            .clip(RoundedCornerShape(8.dp))
            .background(color.copy(alpha = 0.14f))
            .border(1.dp, color.copy(alpha = 0.5f), RoundedCornerShape(8.dp))
            .padding(horizontal = 8.dp, vertical = 4.dp)
    )
}

@Composable
private fun LevelBox(label: String, value: String, color: Color, sub: String?, modifier: Modifier) {
    Column(
        modifier
            .clip(RoundedCornerShape(12.dp))
            .background(Ink.surface2)
            .padding(10.dp)
    ) {
        Text(label, style = MaterialTheme.typography.labelSmall.copy(fontSize = 9.sp), color = Ink.muted)
        Text(value, style = Numbers.copy(fontSize = 15.sp, fontWeight = FontWeight.Bold), color = color)
        if (sub != null) Text(sub, style = MaterialTheme.typography.bodySmall.copy(fontSize = 10.sp), color = Ink.faint)
    }
}

@Composable
private fun StatChip(label: String, value: String, color: Color, modifier: Modifier) {
    Row(
        modifier
            .clip(RoundedCornerShape(10.dp))
            .background(Ink.surface2)
            .padding(horizontal = 10.dp, vertical = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(label, style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp), color = Ink.muted)
        Text(value, style = Numbers.copy(fontSize = 12.sp, fontWeight = FontWeight.Bold), color = color)
    }
}

@Composable
private fun TradeCard(border: Color = Ink.line, content: @Composable () -> Unit) {
    Column(
        Modifier
            .fillMaxWidth()
            .clip(TradeCardShape)
            .background(Ink.surface)
            .border(1.dp, border, TradeCardShape)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) { content() }
}

private fun resultColor(result: TradeResult): Color = when (result) {
    TradeResult.TARGET -> Ink.go
    TradeResult.STOP -> Ink.stop
    TradeResult.TIME -> Ink.warn
    TradeResult.MANUAL -> Ink.done
    TradeResult.OPEN -> Ink.go
}

private fun ptsColor(pts: Double?): Color = when {
    pts == null -> Ink.muted
    pts > 0 -> Ink.go
    pts < 0 -> Ink.stop
    else -> Ink.text
}

private fun timelineColor(step: TimelineStep): Color = when (step.kind) {
    TimelineKind.GO -> Ink.done
    TimelineKind.SKIP -> Ink.muted
    TimelineKind.ENTERED -> Ink.text
    TimelineKind.ALERT -> when (step.alertKind) {
        TradeAlertKind.STOP_HIT, TradeAlertKind.TRAIL_HIT -> Ink.stop
        TradeAlertKind.STOP_TOUCHED, TradeAlertKind.TIME_CHECK, TradeAlertKind.TIME_EXIT -> Ink.warn
        TradeAlertKind.TARGET -> Ink.go
        null -> Ink.warn
    }
    TimelineKind.EXIT -> Ink.done
}
