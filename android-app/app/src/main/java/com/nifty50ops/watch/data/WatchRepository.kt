package com.nifty50ops.watch.data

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
                    buildJsonObject {
                        put("side", g.side.name); put("wall", g.wall); put("entry", g.entry)
                        put("stop", g.stop); put("target", g.target); put("barAt", g.barAt)
                    }
                } else null
                Snap(
                    feed = buildJsonObject {
                        put("live", last != null && now - last.t <= 90_000)
                        put("lastTickAt", last?.t)
                        put("ticks", w.ticks.size)
                    },
                    decision = buildJsonObject { put("state", d.state.name); put("title", d.title) },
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

    /** Merge rules 1–3 for one event. A malformed event is skipped, never aborting the rest. */
    private fun applyEvent(ctx: Context, w: Watcher, ev: JsonObject, now: Long) {
        val type = ev["type"]?.jsonPrimitive?.content ?: return
        val data = ev["data"] as? JsonObject ?: return
        fun num(k: String) = data[k]?.takeIf { it !is JsonNull }?.jsonPrimitive?.doubleOrNull
        fun long(k: String) = data[k]?.takeIf { it !is JsonNull }?.jsonPrimitive?.longOrNull
        val side = data["side"]?.jsonPrimitive?.content?.let { s -> runCatching { Side.valueOf(s) }.getOrNull() }
        when (type) {
            "GO" -> {
                if (side == null) return
                w.adoptGo(side, num("wall") ?: return, num("entry") ?: return, num("stop") ?: return, num("target") ?: return, long("barAt") ?: return, now)
            }
            "TRADE_OPEN" -> {
                if (side == null) return
                if (w.adoptTicket(side, num("entry"), num("stop"), num("target"), long("loggedAt") ?: return)) saveTicket(ctx)
            }
            "TRADE_CLOSE" -> if (w.closeTicketAt(long("loggedAt") ?: return)) saveTicket(ctx)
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
                val data = buildJsonObject {
                    put("side", side.name)
                    put("entry", entry)
                    put("stop", stop)
                    put("target", target)
                    put("loggedAt", now)
                }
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
                    val data = buildJsonObject {
                        put("loggedAt", t.loggedAt)
                        put("closedAt", Clock.now())
                    }
                    io.launch { Sync.postEvent(ctx, "TRADE_CLOSE", data) }
                }
            }
        }
        publish(_ui.value.mode, _ui.value.now)
    }

    init { scope.launch { publish(WatchUi.Mode.Idle, Clock.now()) } }
}
