package com.nifty50ops.watch.ui.manual

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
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
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nifty50ops.watch.agent.JournalDraft
import com.nifty50ops.watch.engine.Tick
import com.nifty50ops.watch.engine.fmtIn
import com.nifty50ops.watch.engine.manual.Excursion
import com.nifty50ops.watch.engine.manual.Feelings
import com.nifty50ops.watch.engine.manual.JournalOpts
import com.nifty50ops.watch.engine.manual.ManualEngine
import com.nifty50ops.watch.engine.manual.MissingInput
import com.nifty50ops.watch.engine.manual.RoundTrip
import com.nifty50ops.watch.engine.manual.RuleCheck
import com.nifty50ops.watch.engine.num
import com.nifty50ops.watch.ui.Chip
import com.nifty50ops.watch.ui.theme.Ink
import com.nifty50ops.watch.ui.theme.Mono
import com.nifty50ops.watch.ui.theme.Numbers

/** services/manualJournal.ts SETUP_TYPES / EXIT_DRIVERS (ids and labels exactly). */
val SETUP_TYPES = listOf("BOUNCE" to "Bounce off floor", "FADE" to "Fade the ceiling", "BREAKOUT" to "Breakout up", "BREAKDOWN" to "Breakdown", "OTHER" to "Other")
val EXIT_DRIVERS = listOf("PLAN" to "Target / stop hit", "PLAN + trail" to "Target, then trailed", "FEAR" to "Fear", "GREED" to "Greed / hope", "TIME" to "Time")

/** One saved trade (what WatchRepository.saveJournalTrade needs). */
data class JournalSave(
    val trip: RoundTrip, val ex: Excursion, val charges: Double?, val stop: Double?, val feelings: Feelings, val setupType: String?, val setup: String?,
    val confirmed: Boolean?, val exitDriver: String?, val exitNote: String?, val rules: List<RuleCheck>, val lesson: String?, val row: String
)

/**
 * JOURNAL — the web Manual tab's journal form: paste Kite's "Executed orders" → round trips with the best/
 * worst Nifty move from the phone's own ticks → one review form → the scalping-journal row(s) → Save.
 */
@Composable
fun JournalScreen(
    day: String,
    dayTicks: List<Tick>,
    defaultStop: Double?,
    onSave: (List<JournalSave>) -> Unit,
    modifier: Modifier = Modifier,
    draft: JournalDraft? = null
) {
    val clip = LocalClipboardManager.current
    var paste by rememberSaveable { mutableStateOf("") }
    var charges by rememberSaveable { mutableStateOf("") }
    var stop by rememberSaveable(draft?.stop, defaultStop) { mutableStateOf((draft?.stop ?: defaultStop)?.let { num(it) } ?: "") }
    var setupType by rememberSaveable(draft?.setupType) { mutableStateOf(draft?.setupType ?: "") }
    var setupNote by rememberSaveable(draft?.setupNote) { mutableStateOf(draft?.setupNote ?: "") }
    var confirmed by rememberSaveable(draft?.confirmed) { mutableStateOf<Boolean?>(draft?.confirmed) }
    var exitDriver by rememberSaveable(draft?.exitDriver) { mutableStateOf(draft?.exitDriver ?: "") }
    var exitNote by rememberSaveable(draft?.exitNote) { mutableStateOf(draft?.exitNote ?: "") }
    var before by rememberSaveable { mutableStateOf<Int?>(null) }
    var worst by rememberSaveable { mutableStateOf<Int?>(null) }
    var after by rememberSaveable { mutableStateOf<Int?>(null) }
    var words by rememberSaveable { mutableStateOf("") }
    var lesson by rememberSaveable { mutableStateOf("") }
    var saved by remember { mutableStateOf(false) }

    val trips = remember(paste) { runCatching { ManualEngine.pairRoundTrips(ManualEngine.parseExecutedOrders(paste)) }.getOrDefault(emptyList()) }
    val feel = Feelings(before, worst, after, words)
    val setupLabel = SETUP_TYPES.firstOrNull { it.first == setupType }?.second ?: ""
    val setupText = listOf(setupLabel, setupNote.trim()).filter { it.isNotEmpty() }.joinToString(": ")
    val exitText = if (exitDriver.isNotEmpty()) "$exitDriver${if (exitNote.isNotBlank()) ": ${exitNote.trim()}" else ""}" else ""
    val stopD = stop.toDoubleOrNull(); val chargesD = charges.toDoubleOrNull()
    val built = trips.mapIndexed { i, t ->
        val ex = ManualEngine.measureExcursion(t, day, dayTicks)
        val rules = ManualEngine.scoreRules(t, i + 1, stopD, ex.spotIn, confirmed)
        val row = ManualEngine.journalRow(day, i + 1, t, ex, JournalOpts(chargesD, setupText, stopD, exitText, ManualEngine.rulesText(rules), lesson.trim(), feel))
        Triple(t, ex, rules) to row
    }
    val missing = ManualEngine.missingFields(MissingInput(stopD, setupType, exitDriver, before, worst, after, lesson, chargesD))

    Column(modifier.verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (draft != null) {
            Text(
                "Draft pre-filled from today's GO (${draft.setupNote}). Paste your Kite fills and add feelings + lesson.",
                style = MaterialTheme.typography.bodySmall,
                color = Ink.done,
                modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Ink.done.copy(alpha = 0.12f)).padding(10.dp)
            )
        }
        Section("1 · KITE EXECUTED ORDERS") {
            Text("Paytm Money / Kite → Orders → Executed: copy the lines and paste them here.", style = MaterialTheme.typography.bodySmall, color = Ink.muted)
            OutlinedTextField(paste, { paste = it; saved = false }, placeholder = { Text("09:42:07  SELL  NIFTY … CE NFO  MIS  65 / 65  236.15  COMPLETE", fontSize = 11.sp) },
                textStyle = Mono.copy(fontSize = 11.sp, color = Ink.text), modifier = Modifier.fillMaxWidth().heightIn(min = 96.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Chip("Paste", false) { clip.getText()?.text?.let { paste = it; saved = false } }
                Chip("Clear", false) { paste = ""; saved = false }
            }
            Text(if (trips.isEmpty()) "No COMPLETE lines yet." else "${trips.size} round trip(s) found.", style = MaterialTheme.typography.bodySmall, color = if (trips.isEmpty()) Ink.faint else Ink.go)
            built.forEach { (b, _) -> val (t, ex, _) = b
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Ink.surface2).padding(10.dp)) {
                    Row { Text("${t.view?.name ?: "?"} · ${t.strike?.let { num(it) } ?: ""} ${t.optionType ?: ""} · ${t.entryTime}→${t.exitTime}", style = Numbers.copy(fontSize = 13.sp), color = Ink.text, modifier = Modifier.weight(1f))
                        Text("${if (t.gross >= 0) "+" else ""}₹${fmtIn(t.gross)}", style = Numbers.copy(fontSize = 13.sp, fontWeight = FontWeight.Bold), color = if (t.gross >= 0) Ink.go else Ink.stop) }
                    Text("Nifty ${ex.spotIn?.let { fmtIn(it) } ?: "?"} → ${ex.spotOut?.let { fmtIn(it) } ?: "?"} · best ${ex.mfe?.let { num(it) } ?: "?"} / worst ${ex.mae?.let { num(it) } ?: "?"} pts · ${t.qty} qty ${t.product}",
                        style = MaterialTheme.typography.bodySmall, color = Ink.muted)
                }
            }
        }
        Section("2 · THE PLAN") {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { NumField("Stop (Nifty)", stop, Modifier.weight(1f)) { stop = it }; NumField("Charges ₹", charges, Modifier.weight(1f)) { charges = it } }
            built.firstOrNull()?.let { (b, _) -> val p = ManualEngine.stopProblem(b.first.view, b.second.spotIn, stopD); if (p.isNotEmpty()) Text(p, style = MaterialTheme.typography.bodySmall, color = Ink.warn) }
            Text("Setup", style = MaterialTheme.typography.labelSmall, color = Ink.muted)
            ChipFlow(SETUP_TYPES, setupType) { setupType = it }
            TextField("Setup note (optional)", setupNote) { setupNote = it }
            Text("App confirmation before entry?", style = MaterialTheme.typography.labelSmall, color = Ink.muted)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { Chip("Yes", confirmed == true) { confirmed = true }; Chip("No", confirmed == false) { confirmed = false }; Chip("?", confirmed == null) { confirmed = null } }
        }
        Section("3 · THE EXIT") {
            ChipFlow(EXIT_DRIVERS, exitDriver) { exitDriver = it }
            TextField("Exit note (optional)", exitNote) { exitNote = it }
        }
        Section("4 · FEELINGS (1 calm … 5 panicky)") {
            Scale("Before", before) { before = it }; Scale("At worst", worst) { worst = it }; Scale("After", after) { after = it }
            TextField("Words (calm, FOMO, fear, hope …)", words) { words = it }
        }
        Section("5 · LESSON") { TextField("One line you want to remember", lesson) { lesson = it } }
        if (built.isNotEmpty()) Section("RULES · PREVIEW") {
            built.forEachIndexed { i, (b, row) ->
                Text("Trade ${i + 1}: ${ManualEngine.rulesText(b.third)}", style = MaterialTheme.typography.bodySmall, color = Ink.text)
                Text(row, style = Mono.copy(fontSize = 10.sp, color = Ink.muted), softWrap = false, modifier = Modifier.horizontalScroll(rememberScrollState()))
            }
            if (missing.isNotEmpty()) Text("Still blank: ${missing.joinToString(", ")}", style = MaterialTheme.typography.bodySmall, color = Ink.warn)
        }
        Button(onClick = {
            onSave(built.map { (b, row) -> JournalSave(b.first, b.second, chargesD, stopD, feel, setupType.ifEmpty { null }, setupText.ifEmpty { null }, confirmed, exitDriver.ifEmpty { null }, exitNote.trim().ifEmpty { null }, b.third, lesson.trim().ifEmpty { null }, row) })
            saved = true
        }, enabled = built.isNotEmpty() && !saved, colors = ButtonDefaults.buttonColors(containerColor = Ink.go), shape = RoundedCornerShape(14.dp), modifier = Modifier.fillMaxWidth().height(52.dp)) {
            Text(if (saved) "Saved ✓ (and sent to the Mac when sync is on)" else "Save ${built.size} trade(s) to the journal", fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
private fun Section(title: String, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(Ink.surface).border(1.dp, Ink.line, RoundedCornerShape(20.dp)).padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(title, style = MaterialTheme.typography.labelSmall, color = Ink.muted); content()
    }
}

@Composable
private fun ChipFlow(options: List<Pair<String, String>>, selected: String, onPick: (String) -> Unit) {
    options.chunked(3).forEach { row -> Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { row.forEach { (id, label) -> Chip(label, id == selected) { onPick(if (id == selected) "" else id) } } } }
}

@Composable
private fun Scale(label: String, value: Int?, onPick: (Int?) -> Unit) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = Ink.text, modifier = Modifier.padding(top = 8.dp).fillMaxWidth(0.22f))
        (1..5).forEach { n -> Chip("$n", value == n) { onPick(if (value == n) null else n) } }
    }
}

@Composable
private fun NumField(label: String, value: String, modifier: Modifier, onChange: (String) -> Unit) =
    OutlinedTextField(value, onChange, label = { Text(label, fontSize = 11.sp) }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = modifier, textStyle = Numbers.copy(fontSize = 15.sp, color = Ink.text))

@Composable
private fun TextField(label: String, value: String, onChange: (String) -> Unit) =
    OutlinedTextField(value, onChange, label = { Text(label, fontSize = 11.sp) }, modifier = Modifier.fillMaxWidth(), textStyle = MaterialTheme.typography.bodyMedium.copy(color = Ink.text))
