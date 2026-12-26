package com.nifty50ops.watch.data

import com.nifty50ops.watch.agent.AgentReportFetcher
import com.nifty50ops.watch.agent.JournalDraft
import com.nifty50ops.watch.agent.JournalDraftBuilder
import com.nifty50ops.watch.agent.PaperTwin
import com.nifty50ops.watch.agent.PaperTwinStore
import com.nifty50ops.watch.agent.TradeAlertEvent
import com.nifty50ops.watch.agent.TradeAlertState
import com.nifty50ops.watch.agent.TradeWatchAlerts
import com.nifty50ops.watch.engine.AlertKind
import com.nifty50ops.watch.engine.istMinutes
import com.nifty50ops.watch.engine.manual.ContextResult
import com.nifty50ops.watch.engine.manual.DayLock
import com.nifty50ops.watch.engine.manual.DayRecordTrade
import com.nifty50ops.watch.engine.manual.Excursion
import com.nifty50ops.watch.engine.manual.Feelings
import com.nifty50ops.watch.engine.manual.GateResult
import com.nifty50ops.watch.engine.manual.ManualEngine
import com.nifty50ops.watch.engine.manual.ManualSnapshot
import com.nifty50ops.watch.engine.manual.OnTrack
import com.nifty50ops.watch.engine.manual.RoundTrip
import com.nifty50ops.watch.engine.manual.RuleCheck
import com.nifty50ops.watch.engine.manual.StopGuardState
import com.nifty50ops.watch.engine.manual.TicketInput
import com.nifty50ops.watch.engine.manual.TicketResult
import com.nifty50ops.watch.engine.manual.WatchedTrade
import com.nifty50ops.watch.engine.manual.Bias
import com.nifty50ops.watch.engine.manual.PreTradeRoutine
import com.nifty50ops.watch.engine.manual.PanelGos
import com.nifty50ops.watch.engine.manual.PreTradeState

import com.nifty50ops.watch.engine.istClock

import kotlinx.coroutines.withContext

import kotlinx.coroutines.Dispatchers

import android.content.Context
import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.Stage
import com.nifty50ops.watch.engine.Tick
import com.nifty50ops.watch.engine.WallsAt
import com.nifty50ops.watch.engine.WatchAlert
import com.nifty50ops.watch.engine.Watcher
import com.nifty50ops.watch.engine.DayDecision
import com.nifty50ops.watch.engine.DayState
import com.nifty50ops.watch.engine.SetupEvent
import com.nifty50ops.watch.engine.FirstGo
import com.nifty50ops.watch.engine.Shadow
import com.nifty50ops.watch.engine.TradeTicket
import com.nifty50ops.watch.engine.istDate
import com.nifty50ops.watch.trades.TradeAlertKind
import com.nifty50ops.watch.trades.TradeEvent
import com.nifty50ops.watch.trades.TradeLog
import com.nifty50ops.watch.trades.TradeRecord
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import java.util.concurrent.Executors
import java.util.zip.GZIPInputStream

data class PeerStatus(val live: Boolean, val offlineSinceIst: String?, val configured: Boolean)

/** What the screens draw. One immutable snapshot, rebuilt after every tick or clock step. */
data class WatchUi(
    val mode: Mode = Mode.Idle,
    val now: Long = System.currentTimeMillis(),
    val decision: DayDecision? = null,
    val spot: Double? = null,
    val open: Double? = null,
    val walls: WallsAt? = null,
    val longStage: Stage = Stage.IDLE,
    val shortStage: Stage = Stage.IDLE,
    val events: List<SetupEvent> = emptyList(),
    val firstGo: FirstGo? = null,
    val shadow: Shadow? = null,
    val alerts: List<WatchAlert> = emptyList(),
    val ticksToday: Int = 0,
    val sparkline: List<Double> = emptyList(),
    val peer: PeerStatus? = null,
    val goSkippedBarAt: Long? = null,
    val openTrade: TradeRecord? = null,
    /** every GO the Manual panel gave today, oldest first */
    val panelGos: List<FirstGo> = emptyList()
) {
    sealed interface Mode {
        data object Idle : Mode
        data class Replay(val day: String, val speed: Int, val progress: Float, val finished: Boolean) : Mode
        data object Live : Mode
    }
}

/**
 * Owns the phone's [Watcher]s and publishes [WatchUi].
 *   LIVE   — fed by WatchService (Paytm every 30 s, exchange-synced clock). Today's ticks are on disk,
 *            so a restart rebuilds the day exactly (Watcher.restore) and does not repeat alerts.
 *   REPLAY — a recorded day with a simulated clock, for practice and testing. Blocked while live
 *            watching runs, so practice can never overwrite the real day.
 */
object WatchRepository {
    /** One thread for everything that touches a Watcher (it is not thread-safe). */
    private val scope = CoroutineScope(SupervisorJob() + Executors.newSingleThreadExecutor { r -> Thread(r, "watcher") }.asCoroutineDispatcher())
    private val _ui = MutableStateFlow(WatchUi())
    val ui: StateFlow<WatchUi> = _ui.asStateFlow()

    /** What the Trades screen draws for today (live or replay practice). */
    data class TradesUi(
        val day: String = "",
        val todayRecords: List<TradeRecord> = emptyList(),
        val openTrade: TradeRecord? = null,
        val closedToday: List<TradeRecord> = emptyList(),
        val todayEvents: List<TradeEvent> = emptyList(),
        val stopGuardState: String? = null,
        val stopGuardMessage: String? = null,
        val currentSpot: Double? = null,
        val practice: Boolean = false,
        val now: Long = 0L
    )

    private val _trades = MutableStateFlow(TradesUi())
    val trades: StateFlow<TradesUi> = _trades.asStateFlow()
    private val tradeEvents = ArrayList<TradeEvent>()
    private var tradeEventsDay: String? = null
    private var tradeEventsVersion = 0

    private val alerts = ArrayList<WatchAlert>()
    private var watcher = Watcher(onAlert = ::onAlert)
    private var replayJob: Job? = null
    @Volatile private var speed = 30
    @Volatile var live = false; private set
    @Volatile var liveStatus: String = ""; private set
    @Volatile var lastLiveTickAtMs: Long? = null; private set
    private var appCtx: Context? = null
    @Volatile private var peer: PeerStatus? = null
    private var lastPresenceFetchAt = 0L
    private val tradeWatchAlerts = TradeWatchAlerts()
    private var lastSavedPaperKey: String? = null
    /** Alerts go here with the decision AT THAT MOMENT (WatchService / MainActivity route them to notifications). */
    var alertSink: (WatchAlert, DayDecision, Boolean) -> Unit = { _, _, _ -> }
    /** Trade-watch guard transition alerts (STOP_TOUCHED / STOP_HIT / TIME_CHECK / TARGET). */
    var tradeAlertSink: (TradeAlertEvent, Boolean) -> Unit = { _, _ -> }

    val replayDays = listOf("2026-12-24", "2026-12-23", "2026-12-15")

    private fun resetTradeEventsForDay(day: String, loadFromDisk: Boolean) {
        tradeEventsDay = day
        tradeEvents.clear()
        if (loadFromDisk) {
            appCtx?.let { tradeEvents.addAll(TradeStore.read(it, day)) }
        }
        tradeEventsVersion++
    }

    private fun recordTradeEvent(day: String, event: TradeEvent, persist: Boolean = live, forcePersist: Boolean = false) {
        if (tradeEventsDay != day) {
            resetTradeEventsForDay(day, loadFromDisk = persist)
        }
        if (event is TradeEvent.Go && tradeEvents.any { it is TradeEvent.Go && it.barAt == event.barAt }) return
        if (event is TradeEvent.Skip && tradeEvents.any { it is TradeEvent.Skip && it.barAt == event.barAt }) return
        if (event is TradeEvent.Entered && tradeEvents.any { it is TradeEvent.Entered && it.at == event.at && it.side == event.side }) return
        if (event is TradeEvent.Alert && (event.kind == TradeAlertKind.STOP_HIT || event.kind == TradeAlertKind.TARGET)) {
            val dup = tradeEvents.any { it is TradeEvent.Alert && it.kind == event.kind && kotlin.math.abs(it.at - event.at) < 30_000L }
            if (dup) return
        }
        tradeEvents.add(event)
        tradeEventsVersion++
        if (persist || forcePersist) {
            appCtx?.let { TradeStore.append(it, day, event) }
        }
    }

    private fun onAlert(a: WatchAlert) {
        alerts.add(0, a)
        if (alerts.size > 30) alerts.removeAt(alerts.size - 1)
        appCtx?.let { saveSent(it) }
        val day = istDate(a.at)
        if (a.kind == AlertKind.GO) {
            watcher.firstGo?.let { g ->
                recordTradeEvent(day, TradeEvent.Go(a.at, g.barAt, g.side, g.wall, g.entry, g.stop, g.target, g.validUntil))
            }
            if (live) appCtx?.let { AgentReportFetcher.fetchGoAfterGo(it) }
        } else if (a.kind == AlertKind.TRADE) {
            TradeLog.alertKindFromTitle(a.title)?.let { kind ->
                val spot = watcher.ticks.lastOrNull()?.spot
                recordTradeEvent(day, TradeEvent.Alert(a.at, kind, spot, a.body.ifBlank { a.title }))
            }
        }
        // the decision from the engine now: the published one is a moment old (it said "No GO yet")
        alertSink(a, watcher.decision(a.at), !live)
    }

    /** Panel GOs the trader skipped (barAt). In memory: a restart shows a still-open one again. */
    private val panelSkipped = mutableSetOf<Long>()

    /** Today's panel GOs (Manual engine, wall-map ● dots) up to [now]. */
    private fun panelGos(now: Long): List<FirstGo> =
        _manual.value.takeIf { it.day == istDate(now) }?.snapshot?.rows?.let(PanelGos::list)?.filter { it.confirmedAt <= now } ?: emptyList()

    /** The first-GO decision, with later panel GOs: a missed first GO no longer ends the day. */
    private fun decisionNow(now: Long): DayDecision {
        val w = watcher
        return PanelGos.apply(now, w.decision(now), panelGos(now), panelSkipped) { w.decision(now, it) }
    }

    private fun publish(mode: WatchUi.Mode, now: Long) {
        val w = watcher
        val last = w.ticks.lastOrNull()
        val stage = { side: Side -> w.events.lastOrNull { it.side == side }?.let { if (it.stage == Stage.CONFIRMED || it.stage == Stage.FAILED) Stage.IDLE else it.stage } ?: Stage.IDLE }
        val day = when (mode) {
            is WatchUi.Mode.Replay -> mode.day
            else -> istDate(now)
        }
        if (tradeEventsDay != day && mode !is WatchUi.Mode.Replay) {
            resetTradeEventsForDay(day, loadFromDisk = true)
        }
        val practice = mode is WatchUi.Mode.Replay
        val ticksForDay = if (w.ticks.isNotEmpty() || practice) {
            w.ticks
        } else {
            // Idle after restart with no live feed yet: load today's ticks once if we have trade events
            if (tradeEvents.isNotEmpty()) appCtx?.let { TickStore.read(it, day) } ?: emptyList() else emptyList()
        }
        val records = if (tradeEvents.isEmpty()) emptyList() else TradeLog.build(day, tradeEvents, ticksForDay, now)
        val openTrade = records.lastOrNull { it.isOpen }
        val closedToday = records.filterNot { it.isOpen }.sortedByDescending { it.enteredAt }
        val openTicket = w.ticket?.takeIf { !it.closed }
        val guard = if (openTicket != null) {
            val watched = WatchedTrade(openTicket.side, openTicket.entry, openTicket.stop, openTicket.target, openTicket.loggedAt)
            val lastBar = w.bars.lastOrNull { it.t + 60_000 <= now }
            ManualEngine.stopGuard(watched, lastBar?.let { it.t to it.c }, last?.spot, now)
        } else null
        _trades.value = TradesUi(
            day = day,
            todayRecords = records,
            openTrade = openTrade,
            closedToday = closedToday,
            todayEvents = tradeEvents.toList(),
            stopGuardState = guard?.state,
            stopGuardMessage = guard?.message,
            currentSpot = last?.spot ?: ticksForDay.lastOrNull()?.spot,
            practice = practice,
            now = now
        )
        _ui.value = WatchUi(
            mode = mode, now = now, decision = decisionNow(now), panelGos = panelGos(now),
            spot = last?.spot, open = w.ticks.lastOrNull { it.open != null }?.open ?: w.ticks.firstOrNull()?.spot,
            walls = w.walls, longStage = stage(Side.LONG), shortStage = stage(Side.SHORT),
            events = w.events.takeLast(80).reversed(), firstGo = w.firstGo, shadow = w.shadow?.copy(),
            alerts = alerts.toList(), ticksToday = w.ticks.size,
            sparkline = w.bars.takeLast(120).map { it.c }, peer = peer,
            goSkippedBarAt = w.goSkippedBarAt,
            openTrade = openTrade
        )
        maybeRefreshManual(mode, now)
    }

    /** The app context, from MainActivity at start (live watching also sets it): Manual works in every mode. */
    fun attach(ctx: Context) {
        val first = appCtx == null
        if (first) appCtx = ctx.applicationContext
        if (first) {
            val today = istDate(Clock.now())
            stopHitDay = loadStopHitDay(ctx.applicationContext, today)
        }
        manualKey = null
        scope.launch {
            if (_ui.value.mode !is WatchUi.Mode.Replay && tradeEvents.isEmpty()) {
                resetTradeEventsForDay(istDate(Clock.now()), loadFromDisk = true)
            }
            publish(_ui.value.mode, _ui.value.now)
        }
    }

    // ---------- MANUAL (native Manual screen) ----------

    /** What the Manual screen draws (ManualEngine.snapshot + the trader's record, guard and lock). */
    data class ManualUi(
        val snapshot: ManualSnapshot? = null, val onTrack: OnTrack? = null, val watched: WatchedTrade? = null,
        val guard: StopGuardState? = null, val lock: DayLock? = null, val tradesToday: Int = 0,
        val day: String = "", val dayTicks: List<Tick> = emptyList(), val practice: Boolean = false,
        /** the pre-trade routine (09:20 scenarios, 09:25 bias) and the side the trader said they're hoping for */
        val routine: PreTradeState? = null, val hope: Bias? = null
    )
    private val hopes = HashMap<String, Bias>()
    private val loggedReads = HashSet<String>()

    /** "Which one am I hoping for?" — named to catch bias. Live: a ROUTINE row in the phone's journal. */
    fun setHope(ctx: Context, hope: Bias) {
        val day = _manual.value.day.ifEmpty { return }
        hopes[day] = hope
        if (!_manual.value.practice) ManualStore.append(ctx, day, buildJsonObject {
            put("event", "ROUTINE"); put("kind", "HOPE"); put("timestamp", Clock.now()); put("hope", hope.name); put("source", "phone")
        })
        _manual.value = _manual.value.copy(hope = hope)
    }

    private fun hopeFor(ctx: Context, day: String, practice: Boolean): Bias? = hopes[day] ?: if (practice) null else
        ManualStore.rows(ctx, day).lastOrNull { it["event"]?.jsonPrimitive?.content == "ROUTINE" && it["kind"]?.jsonPrimitive?.content == "HOPE" }
            ?.get("hope")?.jsonPrimitive?.content?.let { runCatching { Bias.valueOf(it) }.getOrNull() }?.also { hopes[day] = it }

    /** Each checkpoint read once into the journal (live), so the daily scorecard can be filled from it. */
    private fun logRoutineReads(ctx: Context, day: String, s: PreTradeState?) {
        s ?: return
        for (r in s.reads) {
            val key = "$day@${r.at}"
            if (!loggedReads.add(key)) continue
            if (ManualStore.rows(ctx, day).any { it["event"]?.jsonPrimitive?.content == "ROUTINE" && it["kind"]?.jsonPrimitive?.content == "BIAS" && it["at"]?.jsonPrimitive?.content == r.at.toString() }) continue
            ManualStore.append(ctx, day, buildJsonObject {
                put("event", "ROUTINE"); put("kind", "BIAS"); put("timestamp", Clock.now()); put("at", r.at); put("read", r.bias.name)
                put("bull", r.bull); put("bear", r.bear); put("inForce", s.bias?.name); put("source", "phone")
                put("checks", kotlinx.serialization.json.buildJsonArray { r.checks.forEach { c -> add(buildJsonObject { put("id", c.id); put("lean", c.lean.name); put("detail", c.detail) }) } })
            })
        }
    }
    private val _manual = MutableStateFlow(ManualUi())
    val manual: StateFlow<ManualUi> = _manual.asStateFlow()
    private var manualKey: String? = null
    private var manualRealAt = 0L
    private val manualBusy = java.util.concurrent.atomic.AtomicBoolean(false)
    private var stopHitDay: String? = null
    @Volatile private var macJournal: String? = null
    private var macJournalAt = 0L

    /**
     * The full Manual pipeline costs ~30–40 ms on a phone (8 ms on the Mac JVM): run it off the watcher
     * thread, at most every 2 s, and only when the ticks, the trade or the minute changed. In a fast
     * replay that keeps the engine thread free for the alarm path.
     */
    private fun maybeRefreshManual(mode: WatchUi.Mode, now: Long) {
        val ctx = appCtx ?: return
        val w = watcher
        val t = w.ticket
        // no session (replay stopped, market closed): clear at once, so no stale map lingers past the throttle
        if (w.ticks.isEmpty()) { manualKey = null; if (_manual.value.snapshot != null) _manual.value = ManualUi(); return }
        val key = "${w.ticks.size}|${t?.loggedAt}|${t?.closed}|${now / 60_000}"
        val real = System.currentTimeMillis()
        if (key == manualKey || real - manualRealAt < 2_000 || !manualBusy.compareAndSet(false, true)) return
        manualKey = key; manualRealAt = real
        val ticks = ArrayList(w.ticks)
        val practice = mode is WatchUi.Mode.Replay
        io.launch {
            try {
                val day = istDate(now)
                val watched = t?.takeIf { !it.closed }?.let { WatchedTrade(it.side, it.entry, it.stop, it.target, it.loggedAt) }
                val lastBar = com.nifty50ops.watch.engine.toMinuteBars(ticks).lastOrNull { it.t + 60_000 <= now }
                val spot = ticks.lastOrNull()?.spot
                val guard = ManualEngine.stopGuard(watched, lastBar?.let { it.t to it.c }, spot, now)
                if (guard.state == "STOP_HIT" && !practice) {
                    stopHitDay = day
                    saveStopHitDay(ctx, day)
                }
                if (!practice && Sync.configured(ctx) && real - macJournalAt > 10 * 60_000) {
                    macJournalAt = real
                    macJournal = Sync.getReport(ctx, "journal")?.get("body")?.jsonPrimitive?.content
                }
                val record = if (practice) emptyList() else ManualStore.mergedRecord(ctx, macJournal)
                val lock = ManualEngine.dayLock(day, record.map { DayRecordTrade(it.date, it.net, it.gross) }, stopHitDay == day)
                val tradesToday = if (practice) (if (t != null) 1 else 0) else maxOf(ManualStore.ticketsToday(ctx, now), if (t != null) 1 else 0)
                val snap = ManualEngine.snapshot(ticks, now, tradesToday, 1, watched, guard, lock, nextOpenLabel(now))
                val routine = runCatching { PreTradeRoutine.read(ticks, snap?.rows ?: emptyList(), now) }.getOrNull()
                if (!practice) logRoutineReads(ctx, day, routine)
                _manual.value = ManualUi(snap, ManualEngine.onTrack(record), watched, guard, lock, tradesToday, day, ticks, practice, routine, hopeFor(ctx, day, practice))
            } catch (e: Exception) {
                // the Manual screen is advisory: a failure must never touch the watcher
            } finally { manualBusy.set(false) }
        }
    }

    private fun nextOpenLabel(now: Long): String {
        var t = now + 86_400_000L
        while (!com.nifty50ops.watch.engine.isTradingDay(t)) t += 86_400_000L
        return "Next session ${com.nifty50ops.watch.engine.istDayLabel(t).substringBeforeLast(' ')} 09:15"
    }

    /**
     * "Log ticket" on the Manual screen: the TICKET row (same fields as the Mac's Manual tab) and the
     * trade on the watcher (stop/target/time-exit alarms; TRADE_OPEN to the Mac when live). In replay it
     * is practice: nothing is written to the journal.
     */
    fun logManualTicket(ctx: Context, input: TicketInput, check: TicketResult, gate: GateResult, reason: String?, context: ContextResult?) {
        val practice = _ui.value.mode is WatchUi.Mode.Replay
        if (!practice) {
            val now = Clock.now()
            ManualStore.append(ctx, istDate(now), buildJsonObject {
                put("event", "TICKET"); put("timestamp", now); put("side", input.side.name); put("product", input.product.name)
                put("entry", input.entry); put("stop", input.stop); put("target", input.target); put("premium", input.premium)
                put("premiumPerPoint", input.premiumPerPoint); put("qty", input.qty)
                put("checks", kotlinx.serialization.json.buildJsonArray { check.checks.forEach { c -> add(buildJsonObject { put("id", c.id); put("severity", c.severity); put("message", c.message) }) } })
                put("gate", kotlinx.serialization.json.buildJsonArray { gate.items.forEach { g -> add(buildJsonObject { put("id", g.id); put("severity", g.severity); put("message", g.message) }) } })
                put("contextAgainst", context?.against); put("overrideReason", reason?.takeIf { gate.needsReason }); put("spot", _ui.value.spot); put("source", "phone")
            })
        }
        logTrade(input.side, input.entry, input.stop, input.target)
    }

    /**
     * The journal form's Save: a TRADE row in the phone's journal (the Mac's manual.jsonl TRADE shape) and,
     * with sync on, JOURNAL_TRADE to the Mac (protocol v1.1). Closes an open ticket.
     */
    fun saveJournalTrade(
        ctx: Context, day: String, trip: RoundTrip, ex: Excursion, charges: Double?, stop: Double?, feelings: Feelings,
        setupType: String?, setup: String?, confirmed: Boolean?, exitDriver: String?, exitNote: String?, rules: List<RuleCheck>, lesson: String?, row: String
    ) {
        val data = SyncWire.journalTrade(trip, ex, charges, stop, feelings, setupType, setup, confirmed, exitDriver, exitNote, rules, lesson, row)
        ManualStore.append(ctx, day, buildJsonObject { put("event", "TRADE"); put("timestamp", Clock.now()); data.forEach { (k, v) -> put(k, v) }; put("source", "phone") })
        io.launch { if (Sync.configured(ctx)) Sync.postEvent(ctx, "JOURNAL_TRADE", data) }
        if (watcher.ticket?.closed == false) closeTrade()
        manualKey = null // refresh "On track?" on the next publish
        scope.launch { publish(_ui.value.mode, _ui.value.now) }
    }

    // ---------- LIVE (called by WatchService) ----------

    /** Start live watching: rebuild today from disk, restore the logged trade and the alerts already sent. */
    fun liveStart(ctx: Context) = scope.launch {
        appCtx = ctx.applicationContext
        replayJob?.cancel(); replayJob = null
        live = true
        val now = Clock.now()
        val day = istDate(now)
        alerts.clear()
        lastSavedPaperKey = null
        lastLiveTickAtMs = null
        watcher = Watcher(onAlert = ::onAlert)
        val savedTicks = TickStore.read(ctx, day)
        lastLiveTickAtMs = savedTicks.lastOrNull()?.t
        watcher.restore(savedTicks, now, loadTicket(ctx, day), loadSent(ctx, day))
        watcher.restoreGoSkip(loadGoSkip(ctx, day))
        stopHitDay = loadStopHitDay(ctx, day)
        restoreTradeAlerts(ctx, day)
        resetTradeEventsForDay(day, loadFromDisk = true)
        Sync.resetCursor(ctx) // re-apply today's events: an adopted GO/trade is not in the tick file
        publish(WatchUi.Mode.Live, now)
    }

    fun liveTick(ctx: Context, tick: Tick, status: String) = scope.launch {
        liveStatus = status
        lastLiveTickAtMs = tick.t
        TickStore.append(ctx, tick)
        val now = Clock.now()
        watcher.onTick(tick, now)
        evaluateTradeWatch(now, isReplay = false)
        maybePersistPaperTwin(ctx, now, force = false)
        publish(WatchUi.Mode.Live, now)
    }

    fun liveClock(status: String) = scope.launch {
        liveStatus = status
        if (!live) return@launch
        val now = Clock.now()
        watcher.onClock(now)
        evaluateTradeWatch(now, isReplay = false)
        appCtx?.let { maybePersistPaperTwin(it, now, force = istMinutes(now) >= 15 * 60 + 30) }
        publish(WatchUi.Mode.Live, now)
    }

    fun liveStop() = scope.launch {
        appCtx?.let { if (live) maybePersistPaperTwin(it, Clock.now(), force = true) }
        live = false; liveStatus = ""; publish(WatchUi.Mode.Idle, Clock.now())
    }

    /**
     * DEVICE SYNC STEP (SYNC_PROTOCOL.md), called by WatchService every loop while live.
     *
     * Threading (review fix): the network never runs on the watcher thread. A snapshot is taken on the
     * watcher thread, the HTTP calls run on IO (8 s timeouts), and incoming events are applied back on
     * the watcher thread. Overlapping runs are skipped, so a slow network can never delay a tick or a
     * GO alarm.
     */
    private val syncRunning = java.util.concurrent.atomic.AtomicBoolean(false)
    private val io = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    suspend fun syncStep(ctx: Context) {
        if (!live || !Sync.configured(ctx) || !syncRunning.compareAndSet(false, true)) return
        try {
            // 1. snapshot (watcher thread)
            data class Snap(val feed: JsonObject, val decision: JsonObject, val goToPost: JsonObject?)
            val snap = withContext(scope.coroutineContext) {
                val now = Clock.now()
                val w = watcher
                val last = w.ticks.lastOrNull()
                val d = decisionNow(now)
                val g = w.firstGo
                // post today's GO once per day, only from local detection; the flag is persisted with
                // the alerts (sentOnce), so a restart does not post it again
                val goToPost = if (g != null && !w.goFromRemote && w.markOnce("sync-go")) {
                    appCtx?.let { saveSent(it) }
                    SyncWire.go(g.side, g.wall, g.entry, g.stop, g.target, g.barAt)
                } else null
                Snap(
                    feed = SyncWire.feed(last != null && now - last.t <= 90_000, last?.t, w.ticks.size),
                    decision = SyncWire.decision(d.state.name, d.title),
                    goToPost = goToPost
                )
            }
            // 2. network (IO)
            val events = withContext(Dispatchers.IO) {
                snap.goToPost?.let { Sync.postEvent(ctx, "GO", it) }
                Sync.postPresence(ctx, snap.feed, snap.decision, "android")
                Sync.pollEvents(ctx)
            }
            val presence = if (Clock.now() - lastPresenceFetchAt > 2 * 60_000) withContext(Dispatchers.IO) {
                lastPresenceFetchAt = Clock.now()
                Sync.getPresence(ctx)
            } else null
            // 3. apply (watcher thread)
            withContext(scope.coroutineContext) {
                val now = Clock.now()
                val w = watcher
                for (ev in events) applyEvent(ctx, w, ev, now)
                if (presence != null) peer = peerFrom(presence, ctx)
                publish(WatchUi.Mode.Live, now)
            }
        } catch (e: Exception) {
            // best-effort: sync never breaks the watcher
        } finally {
            syncRunning.set(false)
        }
    }

    /** Merge rules 1–3 (+ v1.2 GO_SKIP) (SyncWire.apply); a changed ticket/skip is persisted for restarts. */
    private fun applyEvent(ctx: Context, w: Watcher, ev: JsonObject, now: Long) {
        when (SyncWire.apply(w, ev, now)) {
            SyncWire.Applied.GO -> {
                w.firstGo?.let { g ->
                    recordTradeEvent(istDate(now), TradeEvent.Go(now, g.barAt, g.side, g.wall, g.entry, g.stop, g.target, g.validUntil), persist = true)
                }
                if (live) AgentReportFetcher.fetchGoAfterGo(ctx)
                maybePersistPaperTwin(ctx, now, force = true)
            }
            SyncWire.Applied.TICKET -> {
                saveTicket(ctx)
                w.ticket?.let { tk ->
                    val day = istDate(now)
                    if (!tk.closed) {
                        val g = w.firstGo
                        val onPlan = g != null && tk.side == g.side && tk.loggedAt >= g.barAt && tk.loggedAt <= g.validUntil
                        val goBarAt = if (g != null && tk.side == g.side && tk.loggedAt >= g.barAt) g.barAt else null
                        recordTradeEvent(day, TradeEvent.Entered(tk.loggedAt, tk.side, tk.entry, tk.stop, tk.target, goBarAt, onPlan), persist = true)
                    } else if (tradeEvents.any { it is TradeEvent.Entered && it.at == tk.loggedAt } &&
                        tradeEvents.none { it is TradeEvent.Exit && it.at >= tk.loggedAt }) {
                        recordTradeEvent(day, TradeEvent.Exit(now, w.ticks.lastOrNull()?.spot, "USER"), persist = true)
                    }
                }
                maybePersistPaperTwin(ctx, now, force = true)
            }
            SyncWire.Applied.SKIP -> {
                saveGoSkip(ctx, istDate(now), w.goSkippedBarAt)
                w.firstGo?.let { g ->
                    recordTradeEvent(istDate(now), TradeEvent.Skip(now, g.barAt, g.side, null), persist = true)
                }
                maybePersistPaperTwin(ctx, now, force = true)
            }
            SyncWire.Applied.NONE -> {}
        }
    }

    /** Mac presence → chip state. Live = seen within 90 s with its feed live (SYNC_PROTOCOL.md §2). */
    private fun peerFrom(p: Sync.PresenceInfo, ctx: Context): PeerStatus {
        val mac = p.mac ?: return PeerStatus(false, null, Sync.configured(ctx))
        val at = mac["at"]?.jsonPrimitive?.longOrNull
        val feedLive = (mac["feed"] as? JsonObject)?.get("live")?.jsonPrimitive?.content == "true"
        return if (at != null && p.serverNow - at <= 90_000 && feedLive) PeerStatus(true, null, true)
               else PeerStatus(false, at?.let { istClock(it) }, true)
    }

    // persistence of the day's trade and sent alerts (so a restart neither forgets nor repeats them)
    private fun dayPrefs(ctx: Context) = ctx.getSharedPreferences("day_state", Context.MODE_PRIVATE)
    private fun saveSent(ctx: Context) { if (live) dayPrefs(ctx).edit().putString("day", istDate(Clock.now())).putStringSet("sent", watcher.sentOnce()).apply() }
    private fun loadSent(ctx: Context, day: String): Set<String> = dayPrefs(ctx).takeIf { it.getString("day", "") == day }?.getStringSet("sent", emptySet()) ?: emptySet()
    private fun saveTicket(ctx: Context) {
        val t = watcher.ticket
        val e = dayPrefs(ctx).edit().putString("tday", istDate(Clock.now()))
        if (t == null) e.remove("ticket") else e.putString("ticket", listOf(t.loggedAt, t.side.name, t.entry ?: "", t.stop ?: "", t.target ?: "", t.closed).joinToString("|"))
        e.apply()
    }
    private fun loadTicket(ctx: Context, day: String): TradeTicket? {
        val p = dayPrefs(ctx); if (p.getString("tday", "") != day) return null
        val f = p.getString("ticket", null)?.split("|") ?: return null
        return runCatching { TradeTicket(f[0].toLong(), Side.valueOf(f[1]), f[2].toDoubleOrNull(), f[3].toDoubleOrNull(), f[4].toDoubleOrNull(), closed = f[5] == "true") }.getOrNull()
    }

    private fun saveGoSkip(ctx: Context, day: String, barAt: Long?, reason: String? = null) {
        val e = dayPrefs(ctx).edit().putString("skip_day", day)
        if (barAt == null) e.remove("skip_bar_at").remove("skip_reason")
        else { e.putLong("skip_bar_at", barAt); if (reason != null) e.putString("skip_reason", reason.take(200)) else e.remove("skip_reason") }
        e.apply()
    }
    private fun loadGoSkip(ctx: Context, day: String): Long? {
        val p = dayPrefs(ctx)
        if (p.getString("skip_day", "") != day) return null
        return p.getLong("skip_bar_at", -1L).takeIf { it > 0L }
    }

    private fun saveStopHitDay(ctx: Context, day: String) {
        dayPrefs(ctx).edit().putString("stop_hit_day", day).apply()
    }
    private fun loadStopHitDay(ctx: Context, day: String): String? =
        dayPrefs(ctx).getString("stop_hit_day", null)?.takeIf { it == day }

    private fun saveTradeAlerts(ctx: Context, day: String) {
        dayPrefs(ctx).edit()
            .putString("ta_day", day)
            .putString("ta_key", tradeWatchAlerts.currentTradeKey())
            .putStringSet("ta_sent", tradeWatchAlerts.snapshotSent())
            .putString("ta_exit", tradeWatchAlerts.lastExitState?.name)
            .putBoolean("ta_fired", tradeWatchAlerts.stopGuardFired)
            .apply()
    }
    private fun restoreTradeAlerts(ctx: Context, day: String) {
        val p = dayPrefs(ctx)
        if (p.getString("ta_day", "") != day) {
            tradeWatchAlerts.restore(null, emptySet(), null, false)
            return
        }
        val exit = p.getString("ta_exit", null)?.let { runCatching { TradeAlertState.valueOf(it) }.getOrNull() }
        tradeWatchAlerts.restore(
            key = p.getString("ta_key", null),
            sent = p.getStringSet("ta_sent", emptySet()) ?: emptySet(),
            lastExit = exit,
            guardFired = p.getBoolean("ta_fired", false)
        )
    }

    private fun saveEnteredGoSnapshot(ctx: Context, day: String, go: FirstGo, ticketStop: Double?) {
        val obj = buildJsonObject {
            put("side", go.side.name)
            put("wall", go.wall)
            put("entry", go.entry)
            put("stop", go.stop)
            put("target", go.target)
            put("barAt", go.barAt)
            put("confirmedAt", go.confirmedAt)
            put("validUntil", go.validUntil)
            put("chaseLimit", go.chaseLimit)
            put("timeExitAt", go.timeExitAt)
            if (ticketStop != null) put("ticketStop", ticketStop)
        }
        dayPrefs(ctx).edit()
            .putString("entered_go_day", day)
            .putString("entered_go_json", obj.toString())
            .apply()
    }

    fun hasEnteredGoToday(ctx: Context, day: String = istDate(Clock.now())): Boolean {
        val p = dayPrefs(ctx)
        if (p.getString("entered_go_day", "") == day) return true
        val g = watcher.firstGo
        val t = watcher.ticket
        return live && g != null && t != null && t.side == g.side && t.loggedAt >= g.barAt && istDate(g.barAt) == day
    }

    /** Returns a pre-filled [JournalDraft] for today if an Entered GO exists (even after process death). */
    fun currentJournalDraft(ctx: Context, day: String = istDate(Clock.now())): JournalDraft? {
        val w = watcher
        val g = w.firstGo
        val t = w.ticket
        if (g != null && t != null && t.side == g.side && t.loggedAt >= g.barAt && istDate(g.barAt) == day) {
            return JournalDraftBuilder.build(day, g, t, w.shadow, tradeWatchAlerts.stopGuardFired, tradeWatchAlerts.lastExitState)
        }
        val p = dayPrefs(ctx)
        if (p.getString("entered_go_day", "") != day) return null
        val raw = p.getString("entered_go_json", null) ?: return null
        val o = runCatching { Json.parseToJsonElement(raw).jsonObject }.getOrNull() ?: return null
        val side = o["side"]?.jsonPrimitive?.content?.let { runCatching { Side.valueOf(it) }.getOrNull() } ?: return null
        val restoredGo = FirstGo(
            side = side,
            wall = o["wall"]?.jsonPrimitive?.doubleOrNull ?: return null,
            entry = o["entry"]?.jsonPrimitive?.doubleOrNull ?: return null,
            stop = o["stop"]?.jsonPrimitive?.doubleOrNull ?: return null,
            target = o["target"]?.jsonPrimitive?.doubleOrNull ?: return null,
            barAt = o["barAt"]?.jsonPrimitive?.longOrNull ?: return null,
            confirmedAt = o["confirmedAt"]?.jsonPrimitive?.longOrNull ?: return null,
            validUntil = o["validUntil"]?.jsonPrimitive?.longOrNull ?: return null,
            chaseLimit = o["chaseLimit"]?.jsonPrimitive?.doubleOrNull ?: return null,
            timeExitAt = o["timeExitAt"]?.jsonPrimitive?.longOrNull ?: return null
        )
        val ticketStop = o["ticketStop"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.doubleOrNull
        val stubTicket = ticketStop?.let { TradeTicket(restoredGo.confirmedAt, side, restoredGo.entry, it, restoredGo.target) }
        val taSameDay = p.getString("ta_day", "") == day
        val guardFired = taSameDay && p.getBoolean("ta_fired", false)
        val exitState = if (taSameDay) p.getString("ta_exit", null)?.let { runCatching { TradeAlertState.valueOf(it) }.getOrNull() } else null
        return JournalDraftBuilder.build(day, restoredGo, stubTicket, null, guardFired, exitState)
    }

    private fun evaluateTradeWatch(now: Long, isReplay: Boolean) {
        val w = watcher
        val t = w.ticket?.takeIf { !it.closed } ?: return
        val watched = com.nifty50ops.watch.engine.manual.WatchedTrade(t.side, t.entry, t.stop, t.target, t.loggedAt)
        val lastBar = w.bars.lastOrNull { it.t + 60_000 <= now }
        val spot = w.ticks.lastOrNull()?.spot
        val guard = ManualEngine.stopGuard(watched, lastBar?.let { it.t to it.c }, spot, now)
        val emitted = tradeWatchAlerts.evaluate(watched, guard, spot)
        if (emitted.isEmpty()) return
        val day = istDate(now)
        for (ev in emitted) {
            val alertKind = when (ev.state) {
                TradeAlertState.STOP_TOUCHED -> TradeAlertKind.STOP_TOUCHED
                TradeAlertState.STOP_HIT -> TradeAlertKind.STOP_HIT
                TradeAlertState.TIME_CHECK -> TradeAlertKind.TIME_CHECK
                TradeAlertState.TARGET -> TradeAlertKind.TARGET
            }
            recordTradeEvent(day, TradeEvent.Alert(now, alertKind, spot, ev.body.ifBlank { ev.title }), persist = !isReplay)
            if (ev.state == TradeAlertState.STOP_HIT && !isReplay) {
                stopHitDay = day
                appCtx?.let { saveStopHitDay(it, day) }
                manualKey = null
            }
            // The engine (Watcher.watchTrade) already rings STOP HIT (on touch, repeating), TARGET, TRAIL and
            // TIME EXIT for the logged trade. Only the 15-minute "no progress" check is new information, so it
            // is the one guard state that notifies; the others still drive the day lock and the journal draft.
            if (ev.state == TradeAlertState.TIME_CHECK) tradeAlertSink(ev, isReplay)
        }
        if (!isReplay) appCtx?.let { saveTradeAlerts(it, day) }
    }

    private fun maybePersistPaperTwin(ctx: Context, now: Long, force: Boolean) {
        if (!live) return
        val w = watcher
        val s = w.shadow
        val g = w.firstGo
        val day = istDate(now)
        val closed = s != null && !s.open
        if (!force && !closed) return
        val entered = g != null && (
            (w.ticket != null && w.ticket!!.side == g.side && w.ticket!!.loggedAt >= g.barAt) ||
            hasEnteredGoToday(ctx, day)
        )
        val skipped = g != null && (w.goSkippedBarAt == g.barAt || loadGoSkip(ctx, day) == g.barAt)
        val session = PaperTwin.buildSession(day, g, s, enteredGo = entered, skippedGo = skipped)
        val key = "${session.day}|${session.go?.barAt}|${session.result}|${session.pts}|${session.you}"
        if (key == lastSavedPaperKey) return
        lastSavedPaperKey = key
        PaperTwinStore.save(ctx, session)
    }

    /** Called by DayRunner at 15:35 and WatchService shutdown to persist today's final paper record. */
    fun finalizePaperTwin(ctx: Context, day: String = istDate(Clock.now())) {
        if (!live) return
        scope.launch {
            maybePersistPaperTwin(ctx.applicationContext, Clock.now(), force = true)
        }
    }

    // ---------- REPLAY ----------

    private fun loadAsset(context: Context, day: String): List<Tick> {
        val dbl = { e: JsonElement? -> if (e == null || e is JsonNull) null else e.jsonPrimitive.doubleOrNull }
        // the build gunzips .gz assets and drops the extension; keep the .gz name as a fallback
        val stream = runCatching { context.assets.open("$day.ticks.jsonl") }.getOrNull() ?: GZIPInputStream(context.assets.open("$day.ticks.jsonl.gz"))
        return stream.bufferedReader().readLines().filter { it.isNotBlank() }.map {
            val o = Json.parseToJsonElement(it).jsonObject
            Tick(
                o["t"]!!.jsonPrimitive.longOrNull!!, o["spot"]!!.jsonPrimitive.doubleOrNull!!,
                o["oiLadder"]?.takeIf { e -> e !is JsonNull }?.jsonPrimitive?.content,
                dbl(o["open"]), dbl(o["adv"]), dbl(o["dec"])
            )
        }
    }

    /**
     * Play a recorded day with a simulated clock. `speed` = simulated seconds per real second.
     * `jumpToGo` fast-forwards to 90 s before the day's GO and then plays in real time.
     * Returns false (and does nothing) while live watching runs.
     */
    fun startReplay(context: Context, day: String, startSpeed: Int = 30, jumpToGo: Boolean = false): Boolean {
        if (live) return false
        replayJob?.cancel()
        val app = context.applicationContext
        speed = startSpeed
        replayJob = scope.launch {
            val ticks = loadAsset(app, day)
            alerts.clear()
            tradeWatchAlerts.restore(null, emptySet(), null, false)
            resetTradeEventsForDay(day, loadFromDisk = false)
            watcher = Watcher(onAlert = ::onAlert)
            val goAt = if (jumpToGo) Watcher().also { dry -> ticks.forEach { dry.onTick(it, it.t + 3_000) } }.firstGo?.confirmedAt else null
            val start = ticks.first().t - 60_000
            val end = ticks.last().t + 5 * 60_000
            var clock = start
            var i = 0
            while (isActive && clock < end) {
                val fast = goAt != null && clock < goAt - 90_000
                val step = if (fast) 30_000L else 1_000L
                clock += step
                while (i < ticks.size && ticks[i].t + 3_000 <= clock) { watcher.onTick(ticks[i], ticks[i].t + 3_000); evaluateTradeWatch(ticks[i].t + 3_000, isReplay = true); i++ }
                if (clock / 1000 % 30 == 0L) { watcher.onClock(clock); evaluateTradeWatch(clock, isReplay = true) }
                if (!fast || i % 20 == 0) publish(WatchUi.Mode.Replay(day, if (fast) 999 else speed, (clock - start).toFloat() / (end - start), false), clock)
                delay(if (fast) 4 else maxOf(1L, 1000L / speed))
            }
            publish(WatchUi.Mode.Replay(day, speed, 1f, true), clock)
        }
        return true
    }

    fun setSpeed(s: Int) { speed = s.coerceIn(1, 600) }
    fun stopReplay() {
        if (live) return
        replayJob?.cancel(); replayJob = null
        scope.launch {
            watcher = Watcher(onAlert = ::onAlert)
            alerts.clear()
            resetTradeEventsForDay(istDate(Clock.now()), loadFromDisk = true)
            publish(WatchUi.Mode.Idle, Clock.now())
        }
    }

    fun logTrade(side: Side, entry: Double?, stop: Double?, target: Double?) = scope.launch {
        val now = _ui.value.now
        val first = watcher.firstGo
        // One choice per GO: cannot enter a GO that was already skipped.
        if (first != null && watcher.goSkippedBarAt == first.barAt && side == first.side && now <= first.validUntil + 2 * 60_000L) return@launch
        // the GO on screen: today's first, or a later panel GO
        val g = _ui.value.decision?.takeIf { it.state == DayState.GO }?.go ?: first
        val onPlan = g != null && side == g.side && now >= g.barAt && now <= g.validUntil
        val goBarAt = if (g != null && side == g.side && now >= g.barAt) g.barAt else null
        watcher.logTrade(side, entry, stop, target, now)
        recordTradeEvent(istDate(now), TradeEvent.Entered(now, side, entry, stop, target, goBarAt, onPlan), persist = live)
        appCtx?.let { ctx ->
            if (live) {
                saveTicket(ctx)
                if (g != null && side == g.side && now >= g.barAt) {
                    saveEnteredGoSnapshot(ctx, istDate(now), g, stop ?: g.stop)
                }
                maybePersistPaperTwin(ctx, now, force = true)
                // post TRADE_OPEN event
                val data = SyncWire.tradeOpen(side, entry, stop, target, now)
                io.launch { Sync.postEvent(ctx, "TRADE_OPEN", data) }
            }
        }
        publish(_ui.value.mode, now)
    }

    /** Record Skip on today's GO. One choice per GO; persisted + posts GO_SKIP when live. Replay = practice only. */
    fun skipGo(reason: String? = null) = scope.launch {
        val now = _ui.value.now
        val shown = _ui.value.decision?.takeIf { it.state == DayState.GO }?.go
        if (shown != null && shown.barAt != watcher.firstGo?.barAt) { panelSkipped += shown.barAt; publish(_ui.value.mode, now); return@launch }
        val g = watcher.firstGo ?: return@launch
        if (!watcher.skipGo(g.barAt)) return@launch
        recordTradeEvent(istDate(now), TradeEvent.Skip(now, g.barAt, g.side, reason), persist = live)
        appCtx?.let { ctx ->
            if (live) {
                saveGoSkip(ctx, istDate(now), g.barAt, reason)
                maybePersistPaperTwin(ctx, now, force = true)
                val data = SyncWire.goSkip(g.side, g.barAt, reason)
                io.launch { if (Sync.configured(ctx)) Sync.postEvent(ctx, "GO_SKIP", data) }
            }
        }
        publish(_ui.value.mode, now)
    }

    /** Action-button entry from GoActionReceiver (works even if process was restarted). */
    fun enterGoFromAction(
        ctx: Context, side: Side, entry: Double?, stop: Double?, target: Double?,
        wall: Double, barAt: Long, confirmedAt: Long, replay: Boolean, now: Long
    ) = scope.launch {
        val day = istDate(now)
        if (!replay) {
            // Respect one-choice-per-GO persisted state
            if (loadGoSkip(ctx, day) == barAt || watcher.goSkippedBarAt == barAt) return@launch
            val existingGo = watcher.firstGo ?: FirstGo(
                side, wall, entry ?: 0.0, stop ?: 0.0, target ?: 0.0, barAt, confirmedAt,
                confirmedAt + com.nifty50ops.watch.engine.Plan.GO_VALID_MS,
                (entry ?: 0.0) + (if (side == Side.LONG) 1 else -1) * com.nifty50ops.watch.engine.Plan.CHASE_PTS,
                confirmedAt + com.nifty50ops.watch.engine.Plan.TIME_EXIT_MS
            )
            saveEnteredGoSnapshot(ctx, day, existingGo, stop ?: existingGo.stop)
            if (watcher.ticket == null) {
                watcher.logTrade(side, entry, stop, target, now)
                saveTicket(ctx)
                val onPlan = now >= existingGo.barAt && now <= existingGo.validUntil
                recordTradeEvent(day, TradeEvent.Go(existingGo.confirmedAt, existingGo.barAt, existingGo.side, existingGo.wall, existingGo.entry, existingGo.stop, existingGo.target, existingGo.validUntil), persist = true, forcePersist = true)
                recordTradeEvent(day, TradeEvent.Entered(now, side, entry, stop, target, barAt, onPlan), persist = true, forcePersist = true)
                val data = SyncWire.tradeOpen(side, entry, stop, target, now)
                io.launch { if (Sync.configured(ctx)) Sync.postEvent(ctx, "TRADE_OPEN", data) }
            }
            maybePersistPaperTwin(ctx, now, force = true)
        } else {
            if (watcher.goSkippedBarAt == barAt) return@launch
            if (watcher.ticket == null) {
                val simNow = _ui.value.now
                val onPlan = simNow >= barAt && simNow <= confirmedAt + com.nifty50ops.watch.engine.Plan.GO_VALID_MS
                watcher.logTrade(side, entry, stop, target, simNow)
                recordTradeEvent(istDate(simNow), TradeEvent.Entered(simNow, side, entry, stop, target, barAt, onPlan), persist = false)
            }
        }
        publish(_ui.value.mode, _ui.value.now)
    }

    /** Action-button skip from GoActionReceiver (works even if process was restarted). */
    fun skipGoFromAction(ctx: Context, side: Side, barAt: Long, replay: Boolean, reason: String? = null) = scope.launch {
        val now = Clock.now()
        val day = istDate(now)
        if (!replay) {
            if (loadTicket(ctx, day) != null || hasEnteredGoToday(ctx, day) || watcher.ticket != null) return@launch
            if (loadGoSkip(ctx, day) != null) return@launch
            saveGoSkip(ctx, day, barAt, reason)
            watcher.skipGo(barAt)
            recordTradeEvent(day, TradeEvent.Skip(now, barAt, side, reason), persist = true, forcePersist = true)
            maybePersistPaperTwin(ctx, now, force = true)
            val data = SyncWire.goSkip(side, barAt, reason)
            io.launch { if (Sync.configured(ctx)) Sync.postEvent(ctx, "GO_SKIP", data) }
        } else {
            if (watcher.skipGo(barAt)) {
                val simNow = _ui.value.now
                recordTradeEvent(istDate(simNow), TradeEvent.Skip(simNow, barAt, side, reason), persist = false)
            }
        }
        publish(_ui.value.mode, _ui.value.now)
    }
    fun closeTrade() = scope.launch {
        val t = watcher.ticket
        val wasOpen = t != null && !t.closed
        val exitAt = if (live) Clock.now() else _ui.value.now
        val lastSpot = watcher.ticks.lastOrNull()?.spot
        watcher.closeTrade()
        if (wasOpen) {
            recordTradeEvent(istDate(exitAt), TradeEvent.Exit(exitAt, lastSpot, "USER"), persist = live)
        }
        appCtx?.let { ctx ->
            if (live) {
                saveTicket(ctx)
                // post TRADE_CLOSE event
                if (t != null) {
                    val data = SyncWire.tradeClose(t.loggedAt, exitAt)
                    io.launch { Sync.postEvent(ctx, "TRADE_CLOSE", data) }
                }
            }
        }
        publish(_ui.value.mode, _ui.value.now)
    }

    init { scope.launch { publish(WatchUi.Mode.Idle, Clock.now()) } }
}
