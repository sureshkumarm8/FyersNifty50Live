package com.nifty50ops.watch.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import com.nifty50ops.watch.engine.Tone

object Ink {
    val bg = Color(0xFF0A0E14)
    val surface = Color(0xFF111821)
    val surface2 = Color(0xFF18212D)
    val line = Color(0xFF243041)
    val text = Color(0xFFE7EDF5)
    val muted = Color(0xFF8A97A8)
    val faint = Color(0xFF5B6778)

    val go = Color(0xFF10B981)
    val wait = Color(0xFF7C8BA1)
    val warn = Color(0xFFF59E0B)
    val stop = Color(0xFFF43F5E)
    val done = Color(0xFF38BDF8)
    val off = Color(0xFF5B6778)
    val up = Color(0xFF22C55E)
    val down = Color(0xFFEF4444)
}

fun Tone.color(): Color = when (this) {
    Tone.GO -> Ink.go
    Tone.WAIT -> Ink.wait
    Tone.WARN -> Ink.warn
    Tone.STOP -> Ink.stop
    Tone.DONE -> Ink.done
    Tone.OFF -> Ink.off
}

/** Tabular figures so prices and countdowns do not jitter. */
val Numbers = TextStyle(fontFeatureSettings = "tnum", fontWeight = FontWeight.SemiBold)
val Mono = TextStyle(fontFamily = FontFamily.Monospace, fontFeatureSettings = "tnum")

@Composable
fun WatchTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = darkColorScheme(
            background = Ink.bg, surface = Ink.surface, surfaceVariant = Ink.surface2,
            primary = Ink.go, onPrimary = Color.White, secondary = Ink.done,
            onBackground = Ink.text, onSurface = Ink.text, onSurfaceVariant = Ink.muted, outline = Ink.line,
            error = Ink.stop
        ),
        typography = MaterialTheme.typography.copy(
            displaySmall = MaterialTheme.typography.displaySmall.copy(fontWeight = FontWeight.Black, letterSpacing = (-0.5).sp),
            headlineSmall = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Bold),
            titleMedium = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
            labelSmall = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold, letterSpacing = 1.2.sp)
        ),
        content = content
    )
}
