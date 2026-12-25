package com.nifty50ops.watch.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nifty50ops.watch.data.WatchUi
import com.nifty50ops.watch.engine.OutcomeResult
import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.Stage
import com.nifty50ops.watch.engine.fmtIn
import com.nifty50ops.watch.engine.istClock
import com.nifty50ops.watch.engine.num
import com.nifty50ops.watch.ui.theme.Ink
import com.nifty50ops.watch.ui.theme.Numbers

fun Modifier.clickableNoRipple(onClick: () -> Unit): Modifier = this.then(
    Modifier.clickable(interactionSource = MutableInteractionSource(), indication = null, onClick = onClick)
)

private fun stageColor(s: Stage) = when (s) {
    Stage.CONFIRMED -> Ink.go
    Stage.FAILED -> Ink.stop
    Stage.TURNING -> Ink.warn
    Stage.STALLING -> Ink.done
    Stage.AT_WALL -> Ink.muted
    Stage.IDLE -> Ink.faint
}

@Composable
fun TodayScreen(ui: WatchUi, modifier: Modifier = Modifier) {
    val goT = ui.firstGo?.barAt
    LazyColumn(modifier, contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { SummaryCard(ui) }
        item {
            Row(Modifier.padding(top = 6.dp)) {
                Text("SETUP TIMELINE", style = MaterialTheme.typography.labelSmall, color = Ink.muted, modifier = Modifier.weight(1f))
                Text("LONG ${ui.longStage.name.replace('_', ' ')} · SHORT ${ui.shortStage.name.replace('_', ' ')}", style = MaterialTheme.typography.labelSmall.copy(letterSpacing = 0.sp), color = Ink.faint)
            }
        }
        if (ui.events.isEmpty()) item { Text("No setups yet.", color = Ink.faint, style = MaterialTheme.typography.bodyMedium) }
        items(ui.events, key = { "${it.t}-${it.side}-${it.stage}" }) { e ->
            val isGo = e.stage == Stage.CONFIRMED && e.t == goT
            Row(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp))
                    .background(if (isGo) Ink.go.copy(alpha = 0.14f) else Ink.surface)
                    .border(1.dp, if (isGo) Ink.go.copy(alpha = 0.6f) else Ink.line, RoundedCornerShape(14.dp))
                    .padding(12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(istClock(e.t), style = Numbers.copy(fontSize = 13.sp), color = Ink.muted, modifier = Modifier.width(48.dp))
                Box(Modifier.size(10.dp).clip(CircleShape).background(stageColor(e.stage)))
                Spacer(Modifier.width(10.dp))
                Column(Modifier.weight(1f)) {
                    Text(
                        "${if (e.side == Side.LONG) "LONG off floor" else "SHORT off ceiling"} ${fmtIn(e.wall)} · ${e.stage.name.replace('_', ' ')}${if (isGo) " · TODAY'S GO" else ""}",
                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold), color = Ink.text
                    )
                    Text(e.note, style = MaterialTheme.typography.bodySmall, color = Ink.faint)
                    e.plan?.let { p -> Text("entry ${fmtIn(p.entry)} · stop ${fmtIn(p.stop)} · target ${fmtIn(p.target)}${if (!isGo && goT == null) "" else if (!isGo) " · not counted" else ""}", style = Numbers.copy(fontSize = 12.sp), color = stageColor(e.stage)) }
                }
            }
        }
        if (ui.alerts.isNotEmpty()) {
            item { Text("ALERTS", style = MaterialTheme.typography.labelSmall, color = Ink.muted, modifier = Modifier.padding(top = 6.dp)) }
            items(ui.alerts, key = { "a-${it.at}-${it.title}" }) { a ->
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Ink.surface).padding(12.dp)) {
                    Text("${istClock(a.at)} · ${a.title}", style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold), color = if (a.urgent) Ink.warn else Ink.text)
                    Text(a.body, style = MaterialTheme.typography.bodySmall, color = Ink.faint)
                }
            }
        }
    }
}

@Composable
private fun SummaryCard(ui: WatchUi) {
    val g = ui.firstGo
    val s = ui.shadow
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(Ink.surface).border(1.dp, Ink.line, RoundedCornerShape(20.dp)).padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text("TODAY'S GO", style = MaterialTheme.typography.labelSmall, color = Ink.muted)
        if (g == null) {
            Text("None yet", style = MaterialTheme.typography.headlineSmall, color = Ink.text)
            Text("Only the first confirmation that passes the day rule counts. One trade a day.", style = MaterialTheme.typography.bodySmall, color = Ink.faint)
        } else {
            Text("${g.side} off ${fmtIn(g.wall)} at ${istClock(g.confirmedAt)}", style = MaterialTheme.typography.headlineSmall, color = Ink.text)
            Text("entry ${fmtIn(g.entry)} · stop ${fmtIn(g.stop)} · target ${fmtIn(g.target)} · act until ${istClock(g.validUntil, true)}", style = Numbers.copy(fontSize = 13.sp), color = Ink.muted)
            val res = s?.result
            val (txt, col) = when (res) {
                OutcomeResult.TARGET -> "System trade: TARGET +${num(s.points ?: 0.0)} pts" to Ink.go
                OutcomeResult.STOP -> "System trade: STOP ${num(s.points ?: 0.0)} pts" to Ink.stop
                OutcomeResult.TIME -> "System trade: time exit ${num(s.points ?: 0.0)} pts" to Ink.done
                null -> "System trade: open" to Ink.muted
            }
            Text("$txt (for the record)", style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold), color = col)
        }
        Spacer(Modifier.height(2.dp))
        Text("Floor ${ui.walls?.floor?.let { fmtIn(it) } ?: "—"} · Ceiling ${ui.walls?.ceiling?.let { fmtIn(it) } ?: "—"}", style = MaterialTheme.typography.bodySmall, color = Ink.faint)
    }
}

@Composable
fun Dot(color: Color) = Box(Modifier.size(8.dp).clip(CircleShape).background(color))

@Composable
fun rememberNoRipple() = remember { MutableInteractionSource() }
