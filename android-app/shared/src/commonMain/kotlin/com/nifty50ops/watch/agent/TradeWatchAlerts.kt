package com.nifty50ops.watch.agent

import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.fmtIn
import com.nifty50ops.watch.engine.manual.StopGuardState
import com.nifty50ops.watch.engine.manual.WatchedTrade

/**
 * Pure transition deduplicator for trade-watch alerts after the user taps Entered.
 * Emits each of STOP_TOUCHED, STOP_HIT, TIME_CHECK, TARGET at most once per trade.
 */
enum class TradeAlertState { STOP_TOUCHED, STOP_HIT, TIME_CHECK, TARGET }

data class TradeAlertEvent(
    val state: TradeAlertState,
    val title: String,
    val body: String,
    val fullScreenAlarm: Boolean
)

class TradeWatchAlerts(initialSent: Set<String> = emptySet(), initialTradeKey: String? = null) {
    private var tradeKey: String? = initialTradeKey
    private val notified = HashSet<String>(initialSent)
    var lastExitState: TradeAlertState? = null; private set
    var stopGuardFired: Boolean = false; private set

    fun restore(key: String?, sent: Set<String>, lastExit: TradeAlertState?, guardFired: Boolean) {
        tradeKey = key
        notified.clear()
        notified.addAll(sent)
        lastExitState = lastExit
        stopGuardFired = guardFired
    }

    fun snapshotSent(): Set<String> = notified.toSet()
    fun currentTradeKey(): String? = tradeKey

    fun evaluate(
        watched: WatchedTrade?,
        guard: StopGuardState,
        spot: Double?
    ): List<TradeAlertEvent> {
        if (watched == null) {
            return emptyList()
        }
        val key = "${watched.at ?: 0L}|${watched.side.name}|${watched.stop ?: ""}|${watched.target ?: ""}"
        if (key != tradeKey) {
            tradeKey = key
            notified.clear()
            lastExitState = null
            stopGuardFired = false
        }
        val out = ArrayList<TradeAlertEvent>()
        val target = watched.target
        val sign = if (watched.side == Side.LONG) 1 else -1

        when (guard.state) {
            "STOP_TOUCHED" -> {
                stopGuardFired = true
                if (notified.add(TradeAlertState.STOP_TOUCHED.name)) {
                    out += TradeAlertEvent(
                        TradeAlertState.STOP_TOUCHED,
                        "STOP TOUCHED · exit ready",
                        guard.message.ifBlank { "Spot touched your stop ${fmtIn(watched.stop)}. Have the exit ready." },
                        fullScreenAlarm = false
                    )
                }
            }
            "STOP_HIT" -> {
                stopGuardFired = true
                lastExitState = TradeAlertState.STOP_HIT
                if (notified.add(TradeAlertState.STOP_HIT.name)) {
                    out += TradeAlertEvent(
                        TradeAlertState.STOP_HIT,
                        "STOP HIT · exit now",
                        guard.message.ifBlank { "Stop ${fmtIn(watched.stop)} hit. Exit now — day locked." },
                        fullScreenAlarm = true
                    )
                }
            }
            "TIME_CHECK" -> {
                if (lastExitState != TradeAlertState.STOP_HIT && lastExitState != TradeAlertState.TARGET) {
                    lastExitState = TradeAlertState.TIME_CHECK
                }
                if (notified.add(TradeAlertState.TIME_CHECK.name)) {
                    out += TradeAlertEvent(
                        TradeAlertState.TIME_CHECK,
                        "TIME CHECK · review trade",
                        guard.message.ifBlank { "Time check reached without enough progress. Consider exiting." },
                        fullScreenAlarm = false
                    )
                }
            }
        }

        if (target != null && spot != null && spot.isFinite() && sign * (spot - target) >= 0) {
            if (lastExitState != TradeAlertState.STOP_HIT) {
                lastExitState = TradeAlertState.TARGET
            }
            if (notified.add(TradeAlertState.TARGET.name)) {
                out += TradeAlertEvent(
                    TradeAlertState.TARGET,
                    "TARGET reached",
                    "Nifty ${fmtIn(spot)} reached your target ${fmtIn(target)}. Exit or trail from here.",
                    fullScreenAlarm = false
                )
            }
        }

        return out
    }
}
