package com.nifty50ops.watch.data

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
import com.nifty50ops.watch.engine.SetupEvent
import com.nifty50ops.watch.engine.FirstGo
import com.nifty50ops.watch.engine.Shadow
import com.nifty50ops.watch.engine.TradeTicket
import com.nifty50ops.watch.engine.istDate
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
    val peer: PeerStatus? = null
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

    private val alerts = ArrayList<WatchAlert>()
    private var watcher = Watcher(onAlert = ::onAlert)
    private var replayJob: Job? = null
    @Volatile private var speed = 30
    @Volatile var live = false; private set
    @Volatile var liveStatus: String = ""; private set
    private var appCtx: Context? = null
    @Volatile private var peer: PeerStatus? = null
    private var lastPresenceFetchAt = 0L
    /** Alerts go here with the decision AT THAT MOMENT (WatchService / MainActivity route them to notifications). */
    var alertSink: (WatchAlert, DayDecision, Boolean) -> Unit = { _, _, _ -> }

    val replayDays = listOf("2026-12-24", "2026-12-23", "2026-12-15")

    private fun onAlert(a: WatchAlert) {
        alerts.add(0, a)
        if (alerts.size > 30) alerts.removeAt(alerts.size - 1)
        appCtx?.let { saveSent(it) }
        // the decision from the engine now: the published one is a moment old (it said "No GO yet")
        alertSink(a, watcher.decision(a.at), !live)
    }

    private fun publish(mode: WatchUi.Mode, now: Long) {
        val w = watcher
        val last = w.ticks.lastOrNull()
        val stage = { side: Side -> w.events.lastOrNull { it.side == side }?.let { if (it.stage == Stage.CONFIRMED || it.stage == Stage.FAILED) Stage.IDLE else it.stage } ?: Stage.IDLE }
        _ui.value = WatchUi(
            mode = mode, now = now, decision = w.decision(now),
            spot = last?.spot, open = w.ticks.lastOrNull { it.open != null }?.open ?: w.ticks.firstOrNull()?.spot,
            walls = w.walls, longStage = stage(Side.LONG), shortStage = stage(Side.SHORT),
            events = w.events.takeLast(80).reversed(), firstGo = w.firstGo, shadow = w.shadow?.copy(),
            alerts = alerts.toList(), ticksToday = w.ticks.size,
            sparkline = w.bars.takeLast(120).map { it.c }, peer = peer
        )
        maybeRefreshManual(mode, now)
    }

    /** The app context, from MainActivity at start (live watching also sets it): Manual works in every mode. */
    fun attach(ctx: Context) { if (appCtx == null) appCtx = ctx.applicationContext; manualKey = null; scope.launch { publish(_ui.value.mode, _ui.value.now) } }

    // ---------- MANUAL (native Manual screen) ----------

    /** What the Manual screen draws (ManualEngine.snapshot + the trader's record, guard and lock). */
    data class ManualUi(
        val snapshot: ManualSnapshot? = null, val onTrack: OnTrack? = null, val watched: WatchedTrade? = null,
        val guard: StopGuardState? = null, val lock: DayLock? = null, val tradesToday: Int = 0,
        val day: String = "", val dayTicks: List<Tick> = emptyList(), val practice: Boolean = false
    )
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
                if (guard.state == "STOP_HIT" && !practice) stopHitDay = day
                if (!practice && Sync.configured(ctx) && real - macJournalAt > 10 * 60_000) {
                    macJournalAt = real
                    macJournal = Sync.getReport(ctx, "journal")?.get("body")?.jsonPrimitive?.content
                }
                val record = if (practice) emptyList() else ManualStore.mergedRecord(ctx, macJournal)
                val lock = ManualEngine.dayLock(day, record.map { DayRecordTrade(it.date, it.net, it.gross) }, stopHitDay == day)
                val tradesToday = if (practice) (if (t != null) 1 else 0) else maxOf(ManualStore.ticketsToday(ctx, now), if (t != null) 1 else 0)
                val snap = ManualEngine.snapshot(ticks, now, tradesToday, 1, watched, guard, lock, nextOpenLabel(now))
                _manual.value = ManualUi(snap, ManualEngine.onTrack(record), watched, guard, lock, tradesToday, day, ticks, practice)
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
        watcher = Watcher(onAlert = ::onAlert)
        watcher.restore(TickStore.read(ctx, day), now, loadTicket(ctx, day), loadSent(ctx, day))
        Sync.resetCursor(ctx) // re-apply today's events: an adopted GO/trade is not in the tick file
        publish(WatchUi.Mode.Live, now)
    }

    fun liveTick(ctx: Context, tick: Tick, status: String) = scope.launch {
        liveStatus = status
        TickStore.append(ctx, tick)
        watcher.onTick(tick, Clock.now())
        publish(WatchUi.Mode.Live, Clock.now())
    }

    fun liveClock(status: String) = scope.launch {
        liveStatus = status
        if (!live) return@launch
        watcher.onClock(Clock.now())
        publish(WatchUi.Mode.Live, Clock.now())
    }

    fun liveStop() = scope.launch { live = false; liveStatus = ""; publish(WatchUi.Mode.Idle, Clock.now()) }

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
                val d = w.decision(now)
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

    /** Merge rules 1–3 (SyncWire.apply); a changed ticket is persisted for restarts. */
    private fun applyEvent(ctx: Context, w: Watcher, ev: JsonObject, now: Long) {
        if (SyncWire.apply(w, ev, now) == SyncWire.Applied.TICKET) saveTicket(ctx)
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
                while (i < ticks.size && ticks[i].t + 3_000 <= clock) { watcher.onTick(ticks[i], ticks[i].t + 3_000); i++ }
                if (clock / 1000 % 30 == 0L) watcher.onClock(clock)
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
        scope.launch { watcher = Watcher(onAlert = ::onAlert); alerts.clear(); publish(WatchUi.Mode.Idle, Clock.now()) }
    }

    fun logTrade(side: Side, entry: Double?, stop: Double?, target: Double?) = scope.launch {
        val now = _ui.value.now
        watcher.logTrade(side, entry, stop, target, now)
        appCtx?.let { ctx ->
            if (live) {
                saveTicket(ctx)
                // post TRADE_OPEN event
                val data = SyncWire.tradeOpen(side, entry, stop, target, now)
                io.launch { Sync.postEvent(ctx, "TRADE_OPEN", data) }
            }
        }
        publish(_ui.value.mode, now)
    }
    fun closeTrade() = scope.launch {
        val t = watcher.ticket
        watcher.closeTrade()
        appCtx?.let { ctx ->
            if (live) {
                saveTicket(ctx)
                // post TRADE_CLOSE event
                if (t != null) {
                    val data = SyncWire.tradeClose(t.loggedAt, Clock.now())
                    io.launch { Sync.postEvent(ctx, "TRADE_CLOSE", data) }
                }
            }
        }
        publish(_ui.value.mode, _ui.value.now)
    }

    init { scope.launch { publish(WatchUi.Mode.Idle, Clock.now()) } }
}
