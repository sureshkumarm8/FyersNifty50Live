package com.nifty50ops.watch.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nifty50ops.watch.agent.AgentReportFetcher
import com.nifty50ops.watch.agent.PaperSession
import com.nifty50ops.watch.agent.PaperTwin
import com.nifty50ops.watch.agent.PaperTwinStore
import com.nifty50ops.watch.agent.YouChoice
import com.nifty50ops.watch.data.Clock
import com.nifty50ops.watch.data.WatchUi
import com.nifty50ops.watch.engine.fmtIn
import com.nifty50ops.watch.engine.istClock
import com.nifty50ops.watch.engine.istDate
import com.nifty50ops.watch.engine.num
import com.nifty50ops.watch.ui.theme.Ink
import com.nifty50ops.watch.ui.theme.Numbers
import kotlinx.coroutines.launch

private val PaperCardShape = RoundedCornerShape(20.dp)

@Composable
fun PaperTwinScreen(ui: WatchUi, modifier: Modifier = Modifier) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val reports by AgentReportFetcher.state.collectAsState()
    var localTick by remember { mutableIntStateOf(0) }

    LaunchedEffect(Unit) {
        AgentReportFetcher.ensureLoaded(ctx)
        AgentReportFetcher.refreshPaperReport(ctx)
    }

    val localSessions = remember(localTick, ui.shadow, ui.goSkippedBarAt, ui.mode) {
        PaperTwinStore.loadAll(ctx)
    }
    val macSessions = reports.paper.data?.sessions ?: emptyList()
    val merged = remember(localSessions, macSessions) { PaperTwin.mergeSessions(localSessions, macSessions) }
    val board = remember(merged) { PaperTwin.computeScoreboard(merged, limit = 10) }
    val todayDay = istDate(Clock.now())
    val todaySession = merged.firstOrNull { it.day == todayDay }

    Column(
        modifier
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp)
            .padding(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        if (ui.mode is WatchUi.Mode.Replay) {
            Text(
                "Replay is practice — replayed days are never saved to Paper twin.",
                style = MaterialTheme.typography.bodySmall,
                color = Ink.done,
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(Ink.done.copy(alpha = 0.12f))
                    .padding(10.dp)
            )
        }

        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
            Text("PAPER TWIN · SYSTEM VS YOU", style = MaterialTheme.typography.labelSmall, color = Ink.muted, modifier = Modifier.weight(1f))
            if (reports.loading) {
                CircularProgressIndicator(color = Ink.done, strokeWidth = 2.dp, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(8.dp))
            }
            val cdSec = AgentReportFetcher.cooldownRemainingMs("paper") / 1000
            Chip(if (cdSec > 0) "Wait ${cdSec}s" else "Refresh", selected = cdSec == 0L) {
                if (cdSec == 0L) {
                    localTick++
                    scope.launch { AgentReportFetcher.refreshPaperReport(ctx) }
                }
            }
        }

        // Today's card
        PaperCard(border = Ink.done.copy(alpha = 0.5f)) {
            Text(if (ui.mode is WatchUi.Mode.Replay) "TODAY (REAL DAY, NOT THE REPLAY) · $todayDay" else "TODAY · $todayDay", style = MaterialTheme.typography.labelSmall, color = Ink.muted)
            if (todaySession != null) {
                TodaySessionContent(todaySession)
            } else {
                Text("No paper twin record for today yet.", style = MaterialTheme.typography.bodyMedium, color = Ink.faint)
                Text("Saved automatically when today's shadow closes, when you enter/skip a GO, or at 15:30 IST.", style = MaterialTheme.typography.bodySmall, color = Ink.faint)
            }
        }

        // 10-session scoreboard
        PaperCard {
            Text("10-SESSION SCOREBOARD", style = MaterialTheme.typography.labelSmall, color = Ink.muted)
            if (board.sessionsCount == 0) {
                Text("No sessions recorded yet.", style = MaterialTheme.typography.bodySmall, color = Ink.faint)
            } else {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Metric("SYSTEM PTS", "${if (board.systemPts >= 0) "+" else ""}${num(board.systemPts)}", if (board.systemPts >= 0) Ink.go else Ink.stop, Modifier.weight(1f))
                    Metric("WINS", "${board.wins}/${board.closedCount}${board.winRatePct?.let { " (${num(it)}%)" } ?: ""}", Ink.done, Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Metric("YOUR CHOICES", "${board.enteredCount} in · ${board.skippedCount} skip · ${board.noneCount} none", Ink.text, Modifier.weight(1f))
                    Metric("HESITATION", "${num(board.hesitationCostPts)} pts", if (board.hesitationCostPts > 0) Ink.warn else Ink.go, Modifier.weight(1f))
                }
                Text(
                    "Across the latest ${board.sessionsCount} session(s) (${board.goCount} with a GO). Mac rows override phone rows for the same day.",
                    style = MaterialTheme.typography.bodySmall,
                    color = Ink.faint
                )
            }
        }

        // Merged history list
        if (merged.isNotEmpty()) {
            Text("HISTORY (${merged.size})", style = MaterialTheme.typography.labelSmall, color = Ink.muted)
            merged.forEach { s ->
                PaperCard {
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                        Text(s.day, style = Numbers.copy(fontSize = 14.sp, fontWeight = FontWeight.Bold), color = Ink.text, modifier = Modifier.weight(1f))
                        Text(
                            s.source.uppercase(),
                            style = MaterialTheme.typography.labelSmall.copy(fontSize = 9.sp),
                            color = if (s.source == "mac") Ink.done else Ink.muted,
                            modifier = Modifier
                                .clip(RoundedCornerShape(6.dp))
                                .border(1.dp, Ink.line, RoundedCornerShape(6.dp))
                                .padding(horizontal = 6.dp, vertical = 2.dp)
                        )
                    }
                    Text(PaperTwin.summaryLine(s), style = MaterialTheme.typography.bodySmall, color = when {
                        s.you == YouChoice.SKIPPED && (s.pts ?: 0.0) > 0 -> Ink.warn
                        (s.pts ?: 0.0) > 0 -> Ink.go
                        (s.pts ?: 0.0) < 0 -> Ink.stop
                        else -> Ink.muted
                    })
                }
            }
        }
    }
}

@Composable
private fun TodaySessionContent(s: PaperSession) {
    val lineColor = when {
        s.you == YouChoice.SKIPPED && (s.pts ?: 0.0) > 0 -> Ink.warn
        (s.pts ?: 0.0) > 0 -> Ink.go
        (s.pts ?: 0.0) < 0 -> Ink.stop
        else -> Ink.text
    }
    Text(PaperTwin.summaryLine(s), style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold), color = lineColor)
    s.go?.let { g ->
        Text(
            "${g.side.name} ${istClock(g.barAt)} · entry ${fmtIn(g.entry)} · stop ${fmtIn(g.stop)} · target ${fmtIn(g.target)} · result ${s.result?.name ?: "OPEN"}",
            style = Numbers.copy(fontSize = 12.sp),
            color = Ink.muted
        )
    }
    val cost = PaperTwin.hesitationCost(s)
    if (cost != null && cost > 0) {
        Text("Cost of hesitation: ${num(cost)} pts", style = MaterialTheme.typography.bodySmall, color = Ink.warn)
    }
}

@Composable
private fun Metric(label: String, value: String, color: Color, modifier: Modifier) {
    Column(modifier.clip(RoundedCornerShape(12.dp)).background(Ink.surface2).padding(12.dp)) {
        Text(label, style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp), color = Ink.muted)
        Text(value, style = Numbers.copy(fontSize = 15.sp, fontWeight = FontWeight.Bold), color = color)
    }
}

@Composable
private fun PaperCard(border: Color = Ink.line, content: @Composable () -> Unit) {
    Column(
        Modifier
            .fillMaxWidth()
            .clip(PaperCardShape)
            .background(Ink.surface)
            .border(1.dp, border, PaperCardShape)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) { content() }
}
