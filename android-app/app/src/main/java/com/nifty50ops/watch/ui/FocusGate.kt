package com.nifty50ops.watch.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nifty50ops.watch.engine.DayDecision
import com.nifty50ops.watch.engine.DayState
import com.nifty50ops.watch.ui.theme.Ink
import com.nifty50ops.watch.ui.theme.color
import kotlinx.coroutines.launch

/**
 * FOCUS MODE (2026-12-25): the trader's losses came from rushing into trades the system did not
 * give. Until today's GO is taken or missed, the market and research screens open behind this
 * gate: the decision first, and a deliberate 3-second hold to look anyway (then 10 minutes open).
 */
object Focus {
    const val HOLD_MS = 3_000
    const val UNLOCK_MS = 10 * 60_000L
    /** The day is still "open" for the plan: looking around can only invite a trade. */
    fun locks(d: DayDecision?): Boolean = d != null && d.state in setOf(DayState.WAITING, DayState.GO, DayState.NO_DATA)
}

@Composable
fun FocusGate(d: DayDecision, screen: String, onBack: () -> Unit, onUnlock: () -> Unit) {
    val tone = d.tone.color()
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Box(Modifier.size(72.dp).clip(RoundedCornerShape(24.dp)).background(Ink.surface2), contentAlignment = Alignment.Center) {
            Icon(Icons.Filled.Lock, null, tint = Ink.muted, modifier = Modifier.size(34.dp))
        }
        Text("Focus mode", style = MaterialTheme.typography.labelSmall, color = Ink.muted)
        Text("$screen can wait.", style = MaterialTheme.typography.headlineSmall, color = Ink.text, textAlign = TextAlign.Center)
        Column(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(Ink.surface).border(1.dp, tone.copy(alpha = 0.5f), RoundedCornerShape(20.dp)).padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Text("TODAY'S DECISION", style = MaterialTheme.typography.labelSmall, color = Ink.muted)
            Text(d.title, style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Black), color = tone)
            Text(
                if (d.state == DayState.GO) "There is a GO right now. Act on it from the Decision screen, not from here."
                else "Your plan is the first GO only. Nothing on this screen changes that. The alarm will tell you.",
                style = MaterialTheme.typography.bodyMedium, color = Ink.text.copy(alpha = 0.85f)
            )
        }
        Button(onClick = onBack, colors = ButtonDefaults.buttonColors(containerColor = Ink.done), shape = RoundedCornerShape(14.dp), modifier = Modifier.fillMaxWidth().height(54.dp)) {
            Text("Back to Decision", color = Ink.bg, fontWeight = FontWeight.Bold, fontSize = 16.sp)
        }
        HoldToOpen(onUnlock)
        Text("Opens for 10 minutes. Focus mode ends when today's GO is taken or missed, or after 14:45.", style = MaterialTheme.typography.bodySmall, color = Ink.faint, textAlign = TextAlign.Center)
        Spacer(Modifier.height(8.dp))
    }
}

@Composable
private fun HoldToOpen(onUnlock: () -> Unit) {
    val fill = remember { Animatable(0f) }
    val scope = rememberCoroutineScope()
    Box(
        Modifier.fillMaxWidth().height(50.dp).clip(RoundedCornerShape(14.dp)).background(Ink.surface2)
            .pointerInput(Unit) {
                detectTapGestures(onPress = {
                    val job = scope.launch {
                        fill.animateTo(1f, tween((Focus.HOLD_MS * (1 - fill.value)).toInt(), easing = LinearEasing))
                        if (fill.value >= 1f) onUnlock()
                    }
                    tryAwaitRelease()
                    job.cancel()
                    scope.launch { fill.animateTo(0f, tween(250)) }
                })
            },
        contentAlignment = Alignment.CenterStart
    ) {
        Box(Modifier.fillMaxHeight().fillMaxWidth(fill.value).background(Ink.warn.copy(alpha = 0.35f)))
        Text("Hold 3 s to open anyway", color = Ink.text, fontWeight = FontWeight.SemiBold, modifier = Modifier.align(Alignment.Center))
    }
}
