package com.nifty50ops.watch

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import com.nifty50ops.watch.data.Clock
import com.nifty50ops.watch.data.LiveFeed
import com.nifty50ops.watch.data.Paytm
import com.nifty50ops.watch.data.Sync
import com.nifty50ops.watch.data.WatchRepository
import com.nifty50ops.watch.engine.fmtIn
import com.nifty50ops.watch.engine.isTradingDay
import com.nifty50ops.watch.engine.istClock
import com.nifty50ops.watch.engine.istDate
import com.nifty50ops.watch.engine.istMinutes
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

/**
 * THE WATCHER, in the background. A foreground service (type specialUse: dataSync is capped at
 * 6 h a day on Android 15, a session is 6 h 25 min) with a partial wake lock during market hours,
 * so Doze cannot stretch the 30-second loop. Every reading goes to disk first, then to the engine.
 *
 *   09:00–15:35 IST on trading days: read Paytm every 30 s (aligned to :00/:30 + 2 s on the
 *   exchange clock), engine tick, clock checks, ongoing notification.
 *   Outside: idle checks every 30 s; stops itself after 15:36.
 *
 * It only reads prices. There is no order code anywhere in this app.
 */
class WatchService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var loop: Job? = null
    private var wake: PowerManager.WakeLock? = null
    @Volatile private var lastTickAt = 0L
    @Volatile private var maxGapSec = 0L
    @Volatile private var lastError: String? = null
    @Volatile private var readings = 0

    companion object {
        @Volatile var running = false; private set
        fun start(ctx: Context) { ctx.startForegroundService(Intent(ctx, WatchService::class.java)) }
        fun stop(ctx: Context) { ctx.startService(Intent(ctx, WatchService::class.java).setAction("stop")) }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == "stop") { shutdown(); return START_NOT_STICKY }
        Notifier.channels(this)
        val n = Notifier.ongoing(this, WatchRepository.ui.value.decision, "Starting…")
        if (Build.VERSION.SDK_INT >= 34) startForeground(Notifier.ID_ONGOING, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        else startForeground(Notifier.ID_ONGOING, n)
        if (loop == null) {
            running = true
            Paytm.load(this)
            Sync.init(this)
            WatchRepository.alertSink = { a, d, replay -> Notifier.alert(this, a, d, replay) }
            WatchRepository.tradeAlertSink = { ev, replay -> Notifier.tradeGuardAlert(this, ev, replay) }
            WatchRepository.liveStart(this)
            loop = scope.launch { run() }
        }
        return START_STICKY // HyperOS/Android may kill us; START_STICKY brings the watcher back and it rebuilds the day from disk
    }

    private fun holdWake(on: Boolean) {
        if (on && wake?.isHeld != true) {
            wake = (getSystemService(POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Nifty50Watch:market").apply { acquire(7 * 60 * 60_000L) }
        } else if (!on && wake?.isHeld == true) { wake?.release(); wake = null }
    }

    private fun status(): String {
        val age = if (lastTickAt > 0) (Clock.now() - lastTickAt) / 1000 else null
        val spot = WatchRepository.ui.value.spot
        return listOfNotNull(
            spot?.let { "Nifty ${fmtIn(it)}" },
            age?.let { "last ${it}s ago" },
            "$readings readings",
            if (maxGapSec > 45) "max gap ${maxGapSec}s" else null,
            lastError?.let { "⚠ $it" }
        ).joinToString(" · ")
    }

    private suspend fun run() {
        while (scope.isActive) {
            val now = Clock.now()
            val m = istMinutes(now)
            val marketDay = isTradingDay(now)
            if (!marketDay || m > 15 * 60 + 36) {
                // before stopping, upload today's ticks once per trading day between 15:36 and 15:40
                if (marketDay && m in (15 * 60 + 36)..(15 * 60 + 40)) {
                    WatchRepository.finalizePaperTwin(this@WatchService, istDate(now))
                    // a few tries: this is the only upload of the day before the service stops
                    for (attempt in 1..3) { if (Sync.uploadTicks(this, istDate(now))) break; delay(5_000) }
                }
                holdWake(false)
                WatchRepository.liveClock("Market closed")
                Notifier.updateOngoing(this, WatchRepository.ui.value.decision, "Market closed · the watcher stops")
                delay(3_000); shutdown(); return
            }
            val session = m in (9 * 60)..(15 * 60 + 35)
            holdWake(session)
            if (session) {
                if (!Paytm.loggedInToday(now)) {
                    lastError = if (Paytm.expired) "Paytm login expired" else "Log in to Paytm"
                } else {
                    val r = LiveFeed.read(this)
                    if (r.tick != null) {
                        if (lastTickAt > 0) maxGapSec = maxOf(maxGapSec, (r.tick.t - lastTickAt) / 1000)
                        lastTickAt = r.tick.t; readings++; lastError = null
                        WatchRepository.liveTick(this, r.tick, status())
                    } else lastError = r.error
                }
            }
            WatchRepository.liveClock(status())
            // sync step: post presence, poll events, etc.
            // its own coroutine: sync (network, 8 s timeouts) must never hold up the next 30 s reading
            scope.launch { WatchRepository.syncStep(this@WatchService) }
            delay(60) // let the engine thread publish
            Notifier.updateOngoing(this, WatchRepository.ui.value.decision, status())
            // next :00/:30 + 2 s on the exchange clock (before 09:00: check every 30 s)
            val t = Clock.now()
            val next = (t / 30_000 + 1) * 30_000 + 2_000
            delay((next - t).coerceIn(1_000, 32_000))
        }
    }

    private fun shutdown() {
        running = false
        loop?.cancel(); loop = null
        holdWake(false)
        WatchRepository.liveStop()
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() { running = false; holdWake(false); scope.cancel(); super.onDestroy() }

    @Suppress("unused") private fun clockText() = istClock(Clock.now(), true)
}
