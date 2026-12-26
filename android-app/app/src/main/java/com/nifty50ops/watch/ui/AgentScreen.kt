package com.nifty50ops.watch.ui

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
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
import com.nifty50ops.watch.agent.BriefReport
import com.nifty50ops.watch.agent.CheckFixAction
import com.nifty50ops.watch.agent.CheckSeverity
import com.nifty50ops.watch.agent.GoReport
import com.nifty50ops.watch.agent.HealthReport
import com.nifty50ops.watch.agent.ReportResult
import com.nifty50ops.watch.agent.ReportStatus
import com.nifty50ops.watch.agent.ReviewReport
import com.nifty50ops.watch.agent.SelfCheck
import com.nifty50ops.watch.agent.SelfCheckCollector
import com.nifty50ops.watch.agent.SelfCheckItem
import com.nifty50ops.watch.engine.istClock
import com.nifty50ops.watch.engine.num
import com.nifty50ops.watch.ui.theme.Ink
import com.nifty50ops.watch.ui.theme.Numbers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val AgentCardShape = RoundedCornerShape(20.dp)

@Composable
fun AgentScreen(onNavigate: (String) -> Unit, onOpenPaperTwin: () -> Unit, modifier: Modifier = Modifier) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val reports by AgentReportFetcher.state.collectAsState()
    var checkTick by remember { mutableIntStateOf(0) }
    val notifLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { checkTick++ }

    LaunchedEffect(Unit) {
        AgentReportFetcher.ensureLoaded(ctx)
        AgentReportFetcher.refreshAgentReports(ctx)
    }
    LaunchedEffect(Unit) {
        while (true) {
            delay(2_000)
            checkTick++
        }
    }

    @Suppress("UNUSED_VARIABLE") val t = checkTick
    val items = SelfCheckCollector.evaluate(ctx)
    val failures = SelfCheck.failures(items)

    Column(
        modifier
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp)
            .padding(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        SelfCheckCard(items, failures.size) { action ->
            SelfCheckCollector.executeFix(
                ctx, action,
                onNavigate = onNavigate,
                onRequestNotifications = {
                    if (Build.VERSION.SDK_INT >= 33) notifLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                }
            )
            checkTick++
        }

        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
            Text("MAC REPORTS", style = MaterialTheme.typography.labelSmall, color = Ink.muted, modifier = Modifier.weight(1f))
            if (reports.loading) {
                CircularProgressIndicator(color = Ink.done, strokeWidth = 2.dp, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(8.dp))
            }
            Chip("Paper twin", selected = false, onClick = onOpenPaperTwin)
            Spacer(Modifier.width(6.dp))
            val cdSec = listOf("brief", "go", "review", "health")
                .minOfOrNull { AgentReportFetcher.cooldownRemainingMs(it) }?.div(1000) ?: 0L
            Chip(if (cdSec > 0) "Wait ${cdSec}s" else "Refresh", selected = cdSec == 0L) {
                if (cdSec == 0L) scope.launch { AgentReportFetcher.refreshAgentReports(ctx) }
            }
        }

        if (!reports.syncConfigured) {
            AgentCard(Ink.warn.copy(alpha = 0.45f)) {
                Text("Sync is not configured on this phone. Add your OPS key in App settings to receive Mac reports.", style = MaterialTheme.typography.bodySmall, color = Ink.warn)
            }
        }

        BriefCard(reports.brief)
        GoExplainCard(reports.go)
        ReviewCard(reports.review)
        HealthCard(reports.health)
    }
}

@Composable
private fun AgentCard(border: Color = Ink.line, bg: Color = Ink.surface, content: @Composable () -> Unit) {
    Column(
        Modifier
            .fillMaxWidth()
            .clip(AgentCardShape)
            .background(bg)
            .border(1.dp, border, AgentCardShape)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) { content() }
}

@Composable
private fun Badge(text: String, color: Color) {
    Text(
        text,
        style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp, letterSpacing = 0.6.sp),
        color = color,
        modifier = Modifier
            .clip(RoundedCornerShape(6.dp))
            .background(color.copy(alpha = 0.14f))
            .border(1.dp, color.copy(alpha = 0.5f), RoundedCornerShape(6.dp))
            .padding(horizontal = 7.dp, vertical = 2.dp)
    )
}

@Composable
private fun ReportHeader(title: String, worded: String? = null, day: String? = null, at: Long? = null) {
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
        Text(title, style = MaterialTheme.typography.labelSmall, color = Ink.muted, modifier = Modifier.weight(1f))
        if (worded == "fallback") {
            Badge("worded by fallback", Ink.warn)
        }
    }
    if (day != null || (at != null && at > 0L)) {
        Text(
            listOfNotNull(day, at?.takeIf { it > 0L }?.let { "${istClock(it)} IST" }).joinToString(" · "),
            style = MaterialTheme.typography.bodySmall,
            color = Ink.faint
        )
    }
}

@Composable
private fun MissingText(status: ReportStatus, day: String?) {
    val extra = if (status == ReportStatus.OTHER_DAY && !day.isNullOrBlank()) " (last from $day)" else ""
    Text("Mac hasn't sent this yet$extra", style = MaterialTheme.typography.bodySmall, color = Ink.faint)
}

@Composable
private fun SelfCheckCard(items: List<SelfCheckItem>, failCount: Int, onFix: (CheckFixAction) -> Unit) {
    val hasFail = items.any { !it.ok && it.severity == CheckSeverity.FAIL }
    val border = when {
        hasFail -> Ink.stop.copy(alpha = 0.6f)
        failCount > 0 -> Ink.warn.copy(alpha = 0.5f)
        else -> Ink.go.copy(alpha = 0.5f)
    }
    AgentCard(border = border) {
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
            Text("SELF-CHECK", style = MaterialTheme.typography.labelSmall, color = Ink.muted, modifier = Modifier.weight(1f))
            Badge(
                when {
                    hasFail -> "$failCount TO FIX"
                    failCount > 0 -> "$failCount WARN"
                    else -> "ALL OK"
                },
                when {
                    hasFail -> Ink.stop
                    failCount > 0 -> Ink.warn
                    else -> Ink.go
                }
            )
        }
        items.forEach { item ->
            val color = when {
                item.id == "live_feed" && item.message.startsWith("Outside trading hours") -> Ink.done // information, not a pass
                item.ok -> Ink.go
                item.severity == CheckSeverity.FAIL -> Ink.stop
                else -> Ink.warn
            }
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                Box(Modifier.size(8.dp).clip(CircleShape).background(color))
                Spacer(Modifier.width(10.dp))
                Text(item.message, style = MaterialTheme.typography.bodySmall, color = if (item.ok) Ink.text.copy(alpha = 0.8f) else color, modifier = Modifier.weight(1f))
                val action = item.fixAction
                if (!item.ok && action != null) {
                    Spacer(Modifier.width(8.dp))
                    Text(
                        fixLabel(action),
                        style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp),
                        color = Ink.bg,
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(color)
                            .clickableNoRipple { onFix(action) }
                            .padding(horizontal = 10.dp, vertical = 6.dp)
                    )
                }
            }
        }
    }
}

private fun fixLabel(a: CheckFixAction): String = when (a) {
    CheckFixAction.REQUEST_NOTIFICATIONS -> "Allow"
    CheckFixAction.OPEN_FULL_SCREEN_INTENT_SETTINGS -> "Allow"
    CheckFixAction.OPEN_BATTERY_SETTINGS -> "Fix"
    CheckFixAction.OPEN_EXACT_ALARM_SETTINGS -> "Allow"
    CheckFixAction.OPEN_PAYTM_LOGIN -> "Log in"
    CheckFixAction.START_WATCHING -> "Start"
    CheckFixAction.OPEN_SYNC_SETTINGS -> "Settings"
    CheckFixAction.OPEN_AUTOSTART_SETTINGS -> "Open"
}

@Composable
private fun BriefCard(res: ReportResult<BriefReport>) {
    AgentCard {
        val d = res.data
        ReportHeader("MORNING BRIEF", d?.worded, d?.day, d?.at)
        if (res.status != ReportStatus.OK || d == null) {
            MissingText(res.status, res.day)
        } else {
            d.lines.forEach { line ->
                Row(verticalAlignment = Alignment.Top) {
                    Text("•", color = Ink.done, modifier = Modifier.padding(end = 8.dp))
                    Text(line, style = MaterialTheme.typography.bodyMedium, color = Ink.text)
                }
            }
        }
    }
}

@Composable
private fun GoExplainCard(res: ReportResult<GoReport>) {
    AgentCard(border = if (res.status == ReportStatus.OK) Ink.go.copy(alpha = 0.45f) else Ink.line) {
        val d = res.data
        ReportHeader("GO EXPLANATION", d?.worded, d?.day, d?.at)
        if (res.status != ReportStatus.OK || d == null) {
            MissingText(res.status, res.day)
        } else {
            Text(
                "${d.side} · bar ${if (d.barAt > 0) istClock(d.barAt) else "—"}",
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                color = Ink.go
            )
            Text(d.why, style = MaterialTheme.typography.bodyMedium, color = Ink.text)
            if (d.killers.isNotEmpty()) {
                Text("KILLERS / RISKS", style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp), color = Ink.warn, modifier = Modifier.padding(top = 4.dp))
                d.killers.forEach { k ->
                    Text("• $k", style = MaterialTheme.typography.bodySmall, color = Ink.warn)
                }
            }
        }
    }
}

@Composable
private fun ReviewCard(res: ReportResult<ReviewReport>) {
    AgentCard {
        val d = res.data
        ReportHeader("EOD REVIEW", d?.worded, d?.day, d?.at)
        if (res.status != ReportStatus.OK || d == null) {
            MissingText(res.status, res.day)
        } else {
            Text(d.text, style = MaterialTheme.typography.bodyMedium, color = Ink.text)
            if (d.rulesKept.isNotEmpty()) {
                Text("RULES KEPT", style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp), color = Ink.go, modifier = Modifier.padding(top = 4.dp))
                d.rulesKept.forEach { r -> Text("✓ $r", style = MaterialTheme.typography.bodySmall, color = Ink.go) }
            }
            if (d.rulesBroken.isNotEmpty()) {
                Text("RULES BROKEN", style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp), color = Ink.stop, modifier = Modifier.padding(top = 4.dp))
                d.rulesBroken.forEach { r -> Text("✕ $r", style = MaterialTheme.typography.bodySmall, color = Ink.stop) }
            }
        }
    }
}

@Composable
private fun HealthCard(res: ReportResult<HealthReport>) {
    val d = res.data
    val alarm = res.status == ReportStatus.OK && d?.driftAlarm == true
    AgentCard(
        border = if (alarm) Ink.stop else Ink.line,
        bg = if (alarm) Ink.stop.copy(alpha = 0.08f) else Ink.surface
    ) {
        ReportHeader("WEEKLY HEALTH", null, d?.day, d?.at)
        if (res.status != ReportStatus.OK || d == null) {
            MissingText(res.status, res.day)
        } else {
            if (d.driftAlarm) {
                Column(
                    Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(Ink.stop.copy(alpha = 0.2f))
                        .border(1.dp, Ink.stop, RoundedCornerShape(12.dp))
                        .padding(12.dp)
                ) {
                    Text("DRIFT ALARM", style = MaterialTheme.typography.labelSmall, color = Ink.stop)
                    Text(d.driftText.ifBlank { "Recent performance drifted from baseline." }, style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold), color = Ink.stop)
                }
            } else if (d.driftText.isNotBlank()) {
                Text(d.driftText, style = MaterialTheme.typography.bodyMedium, color = Ink.text)
            }

            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                StatPill("REPLAY (${d.replayDays}d)", "${d.replayWins}/${d.replayN} · ${signedPts(d.replayPts)}", Ink.done, Modifier.weight(1f))
                StatPill("LAST 10", "${d.driftWins}/${d.driftN} · ${signedPts(d.driftPts)}", if (d.driftAlarm) Ink.stop else Ink.go, Modifier.weight(1f))
            }

            if (d.hygiene.isNotEmpty()) {
                Text("HYGIENE", style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp), color = Ink.warn, modifier = Modifier.padding(top = 4.dp))
                d.hygiene.forEach { h ->
                    Text("• ${h.day}: ${h.issue}", style = MaterialTheme.typography.bodySmall, color = Ink.warn)
                }
            }

            if (d.suggestions.isNotEmpty()) {
                Text("SUGGESTIONS (TEXT ONLY · NEVER AUTO-APPLIED)", style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp), color = Ink.muted, modifier = Modifier.padding(top = 4.dp))
                d.suggestions.forEach { s ->
                    Text("• $s", style = MaterialTheme.typography.bodySmall, color = Ink.text.copy(alpha = 0.85f))
                }
            }
        }
    }
}

@Composable
private fun StatPill(label: String, value: String, color: Color, modifier: Modifier) {
    Column(modifier.clip(RoundedCornerShape(12.dp)).background(Ink.surface2).padding(10.dp)) {
        Text(label, style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp), color = Ink.muted)
        Text(value, style = Numbers.copy(fontSize = 14.sp, fontWeight = FontWeight.Bold), color = color)
    }
}

private fun signedPts(v: Double): String = "${if (v >= 0) "+" else ""}${num(v)} pts"
