package com.nifty50ops.watch.agent

import android.content.Context
import com.nifty50ops.watch.data.Clock
import com.nifty50ops.watch.data.Sync
import com.nifty50ops.watch.engine.istDate
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject

/**
 * Fetches and caches the five v1.2 reports off the main thread.
 * Throttle: at most once every 2 minutes per report, EXCEPT `go` with `force = true` right after a GO.
 */
object AgentReportFetcher {
    const val THROTTLE_MS = 2 * 60_000L
    private const val PREFS = "agent_reports"
    private val io = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    data class AgentReportsState(
        val brief: ReportResult<BriefReport> = ReportResult(ReportStatus.MISSING),
        val go: ReportResult<GoReport> = ReportResult(ReportStatus.MISSING),
        val review: ReportResult<ReviewReport> = ReportResult(ReportStatus.MISSING),
        val health: ReportResult<HealthReport> = ReportResult(ReportStatus.MISSING),
        val paper: ReportResult<PaperReport> = ReportResult(ReportStatus.MISSING),
        val loading: Boolean = false,
        val lastFetchByName: Map<String, Long> = emptyMap(),
        val syncConfigured: Boolean = false
    )

    private val _state = MutableStateFlow(AgentReportsState())
    val state: StateFlow<AgentReportsState> = _state.asStateFlow()
    private val rawEnvelopes = HashMap<String, JsonObject>()
    private val lastFetchMs = HashMap<String, Long>()
    private var loaded = false

    private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    @Synchronized
    fun ensureLoaded(ctx: Context, todayIst: String = istDate(Clock.now())) {
        if (loaded) return
        val p = prefs(ctx)
        listOf("brief", "go", "review", "health", "paper").forEach { name ->
            p.getString("raw_$name", null)?.let { raw ->
                runCatching { Json.parseToJsonElement(raw).jsonObject }.getOrNull()?.let { env ->
                    rawEnvelopes[name] = env
                }
            }
            val ts = p.getLong("ts_$name", 0L)
            if (ts > 0L) lastFetchMs[name] = ts
        }
        loaded = true
        republish(ctx, todayIst, loading = false)
    }

    private fun republish(ctx: Context, todayIst: String, loading: Boolean) {
        _state.value = AgentReportsState(
            brief = AgentReports.parseBrief(rawEnvelopes["brief"], todayIst),
            go = AgentReports.parseGo(rawEnvelopes["go"], todayIst),
            review = AgentReports.parseReview(rawEnvelopes["review"], todayIst),
            health = AgentReports.parseHealth(rawEnvelopes["health"]),
            paper = AgentReports.parsePaper(rawEnvelopes["paper"]),
            loading = loading,
            lastFetchByName = HashMap(lastFetchMs),
            syncConfigured = Sync.configured(ctx)
        )
    }

    /** Remaining throttle ms before [name] may be fetched again (0 = allowed now). */
    fun cooldownRemainingMs(name: String, nowRealMs: Long = System.currentTimeMillis()): Long {
        val last = synchronized(this) { lastFetchMs[name] ?: 0L }
        val elapsed = nowRealMs - last
        return if (elapsed >= THROTTLE_MS) 0L else THROTTLE_MS - elapsed
    }

    /** Refresh a single report on IO, honoring the 2-min throttle unless [force] is true. */
    fun fetchOne(ctx: Context, name: String, force: Boolean = false) {
        val app = ctx.applicationContext
        io.launch { fetchOneSuspend(app, name, force) }
    }

    /**
     * Called when a GO fires (local or adopted remote). The Mac posts the `go` report within ~30 s of the
     * GO, so poll at +0, +15, +30, +45, +60, +90 and +120 s and stop as soon as today's report is there.
     */
    fun fetchGoAfterGo(ctx: Context) {
        val app = ctx.applicationContext
        goRetry?.cancel()
        goRetry = io.launch {
            for (waitMs in GO_RETRY_DELAYS_MS) {
                kotlinx.coroutines.delay(waitMs)
                fetchOneSuspend(app, "go", force = true)
                if (_state.value.go.status == ReportStatus.OK) break
            }
        }
    }
    private val GO_RETRY_DELAYS_MS = longArrayOf(0, 15_000, 15_000, 15_000, 15_000, 30_000, 30_000)
    @Volatile private var goRetry: kotlinx.coroutines.Job? = null

    /** Refresh all Agent screen reports (brief, go, review, health) honoring the 2-min throttle. */
    suspend fun refreshAgentReports(ctx: Context) = withContext(Dispatchers.IO) {
        val app = ctx.applicationContext
        ensureLoaded(app)
        val today = istDate(Clock.now())
        if (!Sync.configured(app)) {
            republish(app, today, loading = false)
            return@withContext
        }
        republish(app, today, loading = true)
        listOf("brief", "go", "review", "health").forEach { name ->
            fetchOneInternal(app, name, force = false)
        }
        republish(app, today, loading = false)
    }

    /** Refresh the `paper` report off the main thread, honoring the 2-min throttle. */
    suspend fun refreshPaperReport(ctx: Context) = withContext(Dispatchers.IO) {
        val app = ctx.applicationContext
        ensureLoaded(app)
        val today = istDate(Clock.now())
        if (!Sync.configured(app)) {
            republish(app, today, loading = false)
            return@withContext
        }
        republish(app, today, loading = true)
        fetchOneInternal(app, "paper", force = false)
        republish(app, today, loading = false)
    }

    private suspend fun fetchOneSuspend(app: Context, name: String, force: Boolean) = withContext(Dispatchers.IO) {
        ensureLoaded(app)
        if (!Sync.configured(app)) {
            republish(app, istDate(Clock.now()), loading = false)
            return@withContext
        }
        fetchOneInternal(app, name, force)
        republish(app, istDate(Clock.now()), loading = false)
    }

    private fun fetchOneInternal(app: Context, name: String, force: Boolean) {
        val nowReal = System.currentTimeMillis()
        synchronized(this) {
            val last = lastFetchMs[name] ?: 0L
            if (!force && nowReal - last < THROTTLE_MS) return
            lastFetchMs[name] = nowReal
        }
        val report = Sync.getReport(app, name)
        val edit = prefs(app).edit().putLong("ts_$name", nowReal)
        if (report != null) {
            synchronized(this) { rawEnvelopes[name] = report }
            edit.putString("raw_$name", report.toString())
        }
        edit.apply()
    }
}
