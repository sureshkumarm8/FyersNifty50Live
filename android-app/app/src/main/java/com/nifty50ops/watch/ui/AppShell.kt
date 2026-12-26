package com.nifty50ops.watch.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.NavigationDrawerItem
import androidx.compose.material3.NavigationDrawerItemDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.rememberDrawerState
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nifty50ops.watch.data.Prefs
import com.nifty50ops.watch.data.Sync
import com.nifty50ops.watch.data.TickStore
import com.nifty50ops.watch.data.WatchRepository
import com.nifty50ops.watch.data.WatchUi
import com.nifty50ops.watch.engine.DayState
import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.WatchAlert
import com.nifty50ops.watch.engine.istClock
import com.nifty50ops.watch.engine.num
import com.nifty50ops.watch.ui.theme.Ink
import com.nifty50ops.watch.ui.theme.color
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.Dispatchers
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff

/** The app: navigation drawer (all screens), top bar, content, alert banner. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AppShell(startDest: String? = null, deepLink: String? = null, onDeepLinkConsumed: () -> Unit = {}) {
    val ctx = LocalContext.current
    val ui by WatchRepository.ui.collectAsState()
    val tradesUi by WatchRepository.trades.collectAsState()
    val settings by Prefs.settings.collectAsState()
    var destId by rememberSaveable { mutableStateOf(startDest ?: Dest.Decision.id) }
    var prevDestId by rememberSaveable { mutableStateOf(Dest.Decision.id) }
    var journalDay by rememberSaveable { mutableStateOf<String?>(null) }
    var journalStop by rememberSaveable { mutableStateOf<Double?>(null) }
    fun navigate(to: String, clearJournalOverride: Boolean = true) {
        if (to != destId) {
            if (to == Dest.Journal.id) prevDestId = destId
            else if (clearJournalOverride) { journalDay = null; journalStop = null }
            destId = to
        }
    }
    LaunchedEffect(deepLink) {
        if (!deepLink.isNullOrBlank()) {
            navigate(deepLink)
            onDeepLinkConsumed()
        }
    }
    val dest = Dest.byId(destId)
    var entering by remember { mutableStateOf(false) }
    var unlockedUntil by remember { mutableLongStateOf(0L) }
    val drawer = rememberDrawerState(DrawerValue.Closed)
    val scope = rememberCoroutineScope()
    val web = remember { WebHost(ctx) }

    val focusActive = settings.focusMode && Focus.locks(ui.decision) && System.currentTimeMillis() > unlockedUntil
    BackHandler(enabled = drawer.isOpen || dest != Dest.Decision) {
        if (drawer.isOpen) scope.launch { drawer.close() }
        else if (dest == Dest.Journal) {
            journalDay = null; journalStop = null
            destId = prevDestId
        } else {
            destId = Dest.Decision.id
        }
    }

    ModalNavigationDrawer(
        drawerState = drawer,
        drawerContent = {
            DrawerContent(ui, dest, focusActive) { d -> navigate(d.id); scope.launch { drawer.close() } }
        }
    ) {
        Scaffold(containerColor = Ink.bg, topBar = { TopBar(ui, dest) { scope.launch { drawer.open() } } }) { pad ->
            Box(Modifier.fillMaxSize().padding(pad)) {
                val gate = dest.gated && focusActive
                when {
                    gate -> FocusGate(ui.decision!!, dest.label, onBack = { destId = Dest.Decision.id }, onUnlock = { unlockedUntil = System.currentTimeMillis() + Focus.UNLOCK_MS })
                    dest == Dest.Decision -> HomeScreen(ui, onEntered = { entering = true }, onOpenTrades = { navigate(Dest.Trades.id) })
                    dest == Dest.Agent -> AgentScreen(onNavigate = { target -> navigate(target) }, onOpenPaperTwin = { navigate(Dest.PaperTwin.id) })
                    dest == Dest.Trades -> TradesScreen(
                        trades = tradesUi,
                        onCloseTrade = { WatchRepository.closeTrade() },
                        onJournalTrade = { day, stop ->
                            journalDay = day
                            journalStop = stop
                            navigate(Dest.Journal.id, clearJournalOverride = false)
                        }
                    )
                    dest == Dest.PaperTwin -> PaperTwinScreen(ui)
                    dest == Dest.Today -> TodayScreen(ui)
                    dest == Dest.Replay -> ReplayScreen(ui)
                    dest == Dest.FromTheMac -> FromTheMacScreen(ctx)
                    dest == Dest.ManualNative -> {
                        val manual by WatchRepository.manual.collectAsState()
                        com.nifty50ops.watch.ui.manual.ManualScreen(manual,
                            onTicket = { input, check, gate, reason, context -> WatchRepository.logManualTicket(ctx, input, check, gate, reason, context) },
                            onOpenJournal = { journalDay = null; journalStop = null; navigate(Dest.Journal.id, clearJournalOverride = false) })
                    }
                    dest == Dest.Journal -> {
                        val manual by WatchRepository.manual.collectAsState()
                        val todayDay = manual.day.ifEmpty { com.nifty50ops.watch.engine.istDate(ui.now) }
                        val day = journalDay ?: todayDay
                        val dayTicks = remember(day, manual.dayTicks.size, ui.mode) {
                            if (day == manual.day && manual.dayTicks.isNotEmpty()) manual.dayTicks
                            else TickStore.read(ctx, day)
                        }
                        val defaultStop = journalStop ?: manual.watched?.stop
                        val draft = remember(day, ui.firstGo, ui.decision?.ticket) { WatchRepository.currentJournalDraft(ctx, day) }
                        com.nifty50ops.watch.ui.manual.JournalScreen(day, dayTicks, defaultStop, draft = draft, onSave = { list ->
                            list.forEach { j -> WatchRepository.saveJournalTrade(ctx, day, j.trip, j.ex, j.charges, j.stop, j.feelings, j.setupType, j.setup, j.confirmed, j.exitDriver, j.exitNote, j.rules, j.lesson, j.row) }
                        })
                    }
                    dest == Dest.AppSettings -> SettingsScreen(settings) { f -> Prefs.update(ctx, f) }
                    dest == Dest.Ready -> ReadyScreen(onLogin = { navigate(Dest.Login.id) })
                    dest == Dest.Login -> LoginScreen(onDone = { navigate(Dest.Ready.id) })
                    dest is Dest.Web -> WebScreen(web, settings.webBase, dest)
                }
                Box(Modifier.align(Alignment.BottomCenter).padding(bottom = 12.dp)) { AlertBanner(ui.alerts.firstOrNull(), ui.now) }
            }
        }
    }

    if (entering) {
        val g = ui.decision?.takeIf { it.state == com.nifty50ops.watch.engine.DayState.GO }?.go ?: ui.firstGo
        ModalBottomSheet(onDismissRequest = { entering = false }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = Ink.surface) {
            EnterSheet(g?.side ?: Side.LONG, g?.entry, g?.stop, g?.target) { e, s, t -> WatchRepository.logTrade(g?.side ?: Side.LONG, e, s, t); entering = false }
        }
    }
}

@Composable
private fun DrawerContent(ui: WatchUi, current: Dest, focusActive: Boolean, onPick: (Dest) -> Unit) {
    ModalDrawerSheet(drawerContainerColor = Ink.surface, drawerShape = RoundedCornerShape(topEnd = 24.dp, bottomEnd = 24.dp), modifier = Modifier.width(300.dp)) {
        Column(Modifier.verticalScroll(rememberScrollState()).padding(vertical = 12.dp)) {
            // header: the decision, always visible
            val d = ui.decision
            val tone = d?.tone?.color() ?: Ink.faint
            Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp).fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(tone.copy(alpha = 0.14f)).border(1.dp, tone.copy(alpha = 0.5f), RoundedCornerShape(18.dp)).padding(14.dp)) {
                Text("Nifty50 Watch", style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Black), color = Ink.text)
                Spacer(Modifier.height(6.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(8.dp).clip(CircleShape).background(tone))
                    Spacer(Modifier.width(8.dp))
                    Text(d?.title ?: "…", style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold), color = tone)
                }
                if (focusActive) Text("Focus mode on: market screens wait for the decision.", style = MaterialTheme.typography.bodySmall, color = Ink.muted, modifier = Modifier.padding(top = 4.dp))
                // Mac presence indicator
                PeerChip(ui.peer, Modifier.padding(top = 8.dp))
            }
            Group.entries.forEach { g ->
                Text(g.title, style = MaterialTheme.typography.labelSmall, color = Ink.faint, modifier = Modifier.padding(start = 28.dp, top = 14.dp, bottom = 4.dp))
                Dest.all.filter { it.group == g }.forEach { item ->
                    NavigationDrawerItem(
                        label = { Text(item.label, fontWeight = if (item == current) FontWeight.Bold else FontWeight.Medium) },
                        selected = item == current,
                        onClick = { onPick(item) },
                        icon = { Icon(item.icon, null) },
                        badge = {
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                if (item.needsMac) Text("Mac", style = MaterialTheme.typography.labelSmall.copy(fontSize = 9.sp, letterSpacing = 0.5.sp), color = Ink.muted,
                                    modifier = Modifier.clip(RoundedCornerShape(6.dp)).border(1.dp, Ink.line, RoundedCornerShape(6.dp)).padding(horizontal = 5.dp, vertical = 1.dp))
                                if (item.gated && focusActive) Icon(Icons.Filled.Lock, "focus", tint = Ink.faint, modifier = Modifier.size(14.dp))
                            }
                        },
                        colors = NavigationDrawerItemDefaults.colors(
                            selectedContainerColor = Ink.done.copy(alpha = 0.16f), unselectedContainerColor = Ink.surface,
                            selectedIconColor = Ink.done, selectedTextColor = Ink.text, unselectedIconColor = Ink.muted, unselectedTextColor = Ink.text.copy(alpha = 0.85f)
                        ),
                        modifier = Modifier.padding(horizontal = 12.dp).height(48.dp)
                    )
                }
            }
            HorizontalDivider(color = Ink.line, modifier = Modifier.padding(16.dp))
            Text("\"Mac\" screens use the Mac's local server and are limited from the phone.", style = MaterialTheme.typography.bodySmall, color = Ink.faint, modifier = Modifier.padding(horizontal = 28.dp))
        }
    }
}

@Composable
private fun TopBar(ui: WatchUi, dest: Dest, onMenu: () -> Unit) {
    Row(Modifier.fillMaxWidth().statusBarsPadding().padding(start = 4.dp, end = 16.dp, top = 6.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        IconButton(onClick = onMenu) { Icon(Icons.Filled.Menu, "menu", tint = Ink.text) }
        Column(Modifier.weight(1f)) {
            Text(if (dest == Dest.Decision) "Nifty50 Watch" else dest.label, style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Black), color = Ink.text)
            Text(if (dest == Dest.Decision) "Every panel GO · 3 minutes · one trade" else ui.decision?.title ?: "", style = MaterialTheme.typography.bodySmall, color = if (dest == Dest.Decision) Ink.faint else (ui.decision?.tone?.color() ?: Ink.faint))
        }
        val (label, color) = when (val m = ui.mode) {
            is WatchUi.Mode.Replay -> "REPLAY ${m.day.substring(5)}" to Ink.done
            WatchUi.Mode.Live -> "LIVE" to Ink.go
            WatchUi.Mode.Idle -> "IDLE" to Ink.faint
        }
        Text(label, style = MaterialTheme.typography.labelSmall, color = color,
            modifier = Modifier.clip(RoundedCornerShape(8.dp)).border(1.dp, color.copy(alpha = 0.6f), RoundedCornerShape(8.dp)).padding(horizontal = 8.dp, vertical = 4.dp))
    }
}

/** The newest alert slides up from the bottom for 6 s, only while fresh (never over the decision). */
@Composable
private fun AlertBanner(a: WatchAlert?, now: Long) {
    var shown by remember { mutableStateOf<WatchAlert?>(null) }
    val fresh = a != null && now - a.at in 0..90_000
    LaunchedEffect(a, fresh) { if (a != null && fresh) { shown = a; delay(6_000); if (shown == a) shown = null } else if (a == null) shown = null }
    AnimatedVisibility(shown != null, enter = slideInVertically { it } + fadeIn(), exit = slideOutVertically { it } + fadeOut(), modifier = Modifier.padding(horizontal = 16.dp)) {
        val x = shown ?: return@AnimatedVisibility
        val c = if (x.urgent) Ink.warn else Ink.done
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Ink.surface2).border(1.dp, c, RoundedCornerShape(16.dp)).padding(14.dp)) {
            Text("${istClock(x.at)} · ${x.title}", color = c, fontWeight = FontWeight.Bold)
            Text(x.body, color = Ink.text, style = MaterialTheme.typography.bodySmall)
        }
    }
}

@Composable
private fun EnterSheet(side: Side, entry: Double?, stop: Double?, target: Double?, onSave: (Double?, Double?, Double?) -> Unit) {
    var e by remember { mutableStateOf(entry?.let { num(it) } ?: "") }
    var s by remember { mutableStateOf(stop?.let { num(it) } ?: "") }
    var t by remember { mutableStateOf(target?.let { num(it) } ?: "") }
    Column(Modifier.padding(horizontal = 20.dp).padding(bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Log your ${side.name} entry", style = MaterialTheme.typography.headlineSmall, color = Ink.text)
        Text("Nifty levels. Prefilled from today's GO; change them to what you actually set. Place the stop in Paytm now.", style = MaterialTheme.typography.bodySmall, color = Ink.muted)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            listOf(Triple("Entry", e) { v: String -> e = v }, Triple("Stop", s) { v: String -> s = v }, Triple("Target", t) { v: String -> t = v }).forEach { (label, value, set) ->
                OutlinedTextField(value, set, label = { Text(label) }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.weight(1f))
            }
        }
        Button(onClick = { onSave(e.toDoubleOrNull(), s.toDoubleOrNull(), t.toDoubleOrNull()) }, colors = ButtonDefaults.buttonColors(containerColor = Ink.go), shape = RoundedCornerShape(14.dp), modifier = Modifier.fillMaxWidth().height(54.dp)) {
            Text("Start watching my trade", fontWeight = FontWeight.Bold, fontSize = 16.sp)
        }
    }
}

@Composable
fun ReplayScreen(ui: WatchUi) {
    Column(Modifier.verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        ReplayCard(ui)
        Text("The replay drives the Decision and Today screens with a recorded day's clock. Open Decision to practise acting within 3 minutes.",
            style = MaterialTheme.typography.bodySmall, color = Ink.faint, modifier = Modifier.padding(horizontal = 4.dp))
    }
}

@Composable
fun SettingsScreen(s: Prefs.Settings, update: ((Prefs.Settings) -> Prefs.Settings) -> Unit) {
    var base by remember(s.webBase) { mutableStateOf(s.webBase) }
    var opsKey by remember { mutableStateOf("") }
    var showOpsKey by remember { mutableStateOf(false) }
    val ctx = LocalContext.current

    // The field always starts EMPTY (review fix 2026-12-25): it used to be pre-filled with "••••••••",
    // so pasting a key appended it to the dots and saved a wrong key. Saved state is shown as text.
    var keySaved by remember { mutableStateOf(Sync.configured(ctx)) }
    var keyStatus by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    var checking by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    fun check() {
        checking = true
        scope.launch {
            keyStatus = withContext(Dispatchers.IO) { Sync.verify(ctx) }
            checking = false
        }
    }

    Column(Modifier.verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        SettingCard {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Focus mode", style = MaterialTheme.typography.titleMedium, color = Ink.text)
                    Text("Market and research screens wait behind the decision until today's GO is taken or missed. Hold 3 s to look anyway.", style = MaterialTheme.typography.bodySmall, color = Ink.muted)
                }
                Spacer(Modifier.width(12.dp))
                Switch(checked = s.focusMode, onCheckedChange = { v -> update { it.copy(focusMode = v) } }, colors = SwitchDefaults.colors(checkedTrackColor = Ink.go))
            }
        }
        SettingCard {
            Text("Web app address", style = MaterialTheme.typography.titleMedium, color = Ink.text)
            Text("Where the web screens load from. Default: the Vercel app. With the phone on USB and `adb reverse tcp:5173 tcp:5173`, http://localhost:5173 opens the Mac's dev server (\"Mac\" screens then work).", style = MaterialTheme.typography.bodySmall, color = Ink.muted)
            OutlinedTextField(base, { base = it }, singleLine = true, modifier = Modifier.fillMaxWidth().padding(top = 6.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 6.dp)) {
                Chip("Save", selected = true) { update { it.copy(webBase = base.trim().ifEmpty { Prefs.DEFAULT_WEB }) } }
                Chip("Vercel", selected = false) { base = Prefs.DEFAULT_WEB; update { it.copy(webBase = Prefs.DEFAULT_WEB) } }
                Chip("Mac over USB", selected = false) { base = "http://localhost:5173"; update { it.copy(webBase = "http://localhost:5173") } }
            }
        }
        SettingCard {
            Text("Sync with the Mac", style = MaterialTheme.typography.titleMedium, color = Ink.text)
            Text("Share the day's GO, logged trades, presence, and reports. Use the same OPS_PUSH_KEY as the Mac (.env.local) and Vercel.", style = MaterialTheme.typography.bodySmall, color = Ink.muted)
            Text(if (keySaved) "Key saved on this phone ✓ (paste a new one to replace it)" else "No key saved yet",
                style = MaterialTheme.typography.bodySmall, color = if (keySaved) Ink.go else Ink.warn, modifier = Modifier.padding(top = 4.dp))
            OutlinedTextField(
                opsKey, 
                { opsKey = it }, 
                singleLine = true, 
                modifier = Modifier.fillMaxWidth().padding(top = 6.dp),
                visualTransformation = if (showOpsKey) VisualTransformation.None else PasswordVisualTransformation(),
                trailingIcon = {
                    IconButton({ showOpsKey = !showOpsKey }) {
                        Icon(if (showOpsKey) Icons.Filled.VisibilityOff else Icons.Filled.Visibility, null, tint = Ink.muted)
                    }
                },
                label = { Text(if (keySaved) "New OPS key (optional)" else "OPS key", color = Ink.muted) },
                placeholder = { Text("paste the key here", color = Ink.faint) }
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 6.dp)) {
                Chip(if (checking) "Checking…" else "Save", selected = true) {
                    val k = opsKey.trim()
                    when {
                        checking -> {}
                        k.isEmpty() && keySaved -> check() // nothing new typed: just re-test the saved key
                        k.isEmpty() -> keyStatus = false to "Paste the key first."
                        k.contains('•') || k.any { it.isWhitespace() } -> keyStatus = false to "That is not a key (it contains dots or spaces). Clear the field and paste only the key."
                        else -> { Sync.setKey(ctx, k); keySaved = true; opsKey = ""; check() }
                    }
                }
                if (keySaved) Chip("Test", selected = false) { if (!checking) check() }
                if (keySaved) Chip("Clear", selected = false) { Sync.clearKey(ctx); keySaved = false; keyStatus = null; opsKey = "" }
            }
            keyStatus?.let { (ok, msg) ->
                Text(msg, style = MaterialTheme.typography.bodySmall, color = if (ok) Ink.go else Ink.warn, modifier = Modifier.padding(top = 6.dp))
            }
            if (keyStatus == null && Sync.lastError != null) {
                Text("⚠ ${Sync.lastError}", style = MaterialTheme.typography.bodySmall, color = Ink.stop, modifier = Modifier.padding(top = 4.dp))
            }
            if (Sync.lastSyncAt > 0) {
                val ago = (System.currentTimeMillis() - Sync.lastSyncAt) / 1000
                val ageStr = if (ago < 60) "${ago}s" else if (ago < 3600) "${ago / 60}m" else "${ago / 3600}h"
                Text("Last sync: $ageStr ago", style = MaterialTheme.typography.labelSmall, color = Ink.muted)
            }
        }
        SettingCard {
            Text("Coming next", style = MaterialTheme.typography.titleMedium, color = Ink.text)
            Text("Paytm login (you type the OTP), live watching in the background, the GO alarm over the lock screen, and the battery checklist for HyperOS.", style = MaterialTheme.typography.bodySmall, color = Ink.muted)
        }
    }
}

@Composable
private fun SettingCard(content: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(Ink.surface).border(1.dp, Ink.line, RoundedCornerShape(20.dp)).padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) { content() }
}

@Suppress("unused") private val keep = DayState.GO
