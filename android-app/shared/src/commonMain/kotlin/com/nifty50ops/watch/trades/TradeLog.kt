package com.nifty50ops.watch.trades

import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.Tick
import com.nifty50ops.watch.engine.fmtIn
import com.nifty50ops.watch.engine.istClock
import com.nifty50ops.watch.engine.num
import com.nifty50ops.watch.engine.r1

/**
 * Shared trade log (pure Kotlin, no java.* — runs identically on Android, JVM and iOS).
 * Records every event from GO / SKIP -> ENTERED -> ALERT(s) -> EXIT, and builds per-trade
 * [TradeRecord]s with sign-aware spot pts, MFE/MAE, live pts, plan-following flags, and an
 * ordered timeline.
 */

enum class TradeEventType { GO, SKIP, ENTERED, ALERT, EXIT }

enum class TradeAlertKind {
    STOP_TOUCHED,
    STOP_HIT,
    TARGET,
    TRAIL_HIT,
    TIME_CHECK,
    TIME_EXIT
}

enum class TradeResult { TARGET, STOP, TIME, MANUAL, OPEN }

enum class TimelineKind { GO, SKIP, ENTERED, ALERT, EXIT }

sealed class TradeEvent {
    abstract val at: Long
    abstract val type: TradeEventType

    data class Go(
        override val at: Long,
        val barAt: Long,
        val side: Side,
        val wall: Double,
        val entry: Double,
        val stop: Double,
        val target: Double,
        val validUntil: Long
    ) : TradeEvent() {
        override val type: TradeEventType get() = TradeEventType.GO
    }

    data class Skip(
        override val at: Long,
        val barAt: Long,
        val side: Side,
        val reason: String? = null
    ) : TradeEvent() {
        override val type: TradeEventType get() = TradeEventType.SKIP
    }

    data class Entered(
        override val at: Long,
        val side: Side,
        val entry: Double?,
        val stop: Double?,
        val target: Double?,
        val goBarAt: Long? = null,
        val onPlan: Boolean = false
    ) : TradeEvent() {
        override val type: TradeEventType get() = TradeEventType.ENTERED
    }

    data class Alert(
        override val at: Long,
        val kind: TradeAlertKind,
        val spot: Double?,
        val text: String
    ) : TradeEvent() {
        override val type: TradeEventType get() = TradeEventType.ALERT
    }

    data class Exit(
        override val at: Long,
        val spot: Double?,
        val reason: String = "USER"
    ) : TradeEvent() {
        override val type: TradeEventType get() = TradeEventType.EXIT
    }
}

data class TimelineStep(
    val at: Long,
    val kind: TimelineKind,
    val label: String,
    val text: String,
    val spot: Double? = null,
    val alertKind: TradeAlertKind? = null
)

data class FollowedPlan(
    /** True if entered inside the matching GO's 3-min window, false if late or no matching GO. */
    val inWindow: Boolean?,
    /** True if exit spot did not breach stop by more than 8 pts. Null while open or missing stop/exit. */
    val stopKept: Boolean?,
    /** True if at most one trade was entered on this day. */
    val oneTradeADay: Boolean
) {
    val allKept: Boolean
        get() = (inWindow == true) && (stopKept != false) && oneTradeADay
}

data class TradeRecord(
    val day: String,
    val side: Side,
    val entry: Double?,
    val stop: Double?,
    val target: Double?,
    val goBarAt: Long?,
    val enteredAt: Long,
    val exitedAt: Long?,
    val exitSpot: Double?,
    val exitReason: String?,
    /** Sign-aware spot points for a closed trade (r1). Null when open or missing entry/exitSpot. */
    val pts: Double?,
    /** Sign-aware spot points for an open trade (r1). Null when closed or missing entry/spot. */
    val livePts: Double?,
    val result: TradeResult,
    /** Whole minutes held from entry to exit (or [now] if open). */
    val heldMin: Int,
    /** Max favorable excursion in spot pts (>= 0, r1) from entry. */
    val mfe: Double?,
    /** Max adverse excursion in spot pts (<= 0, r1) from entry. */
    val mae: Double?,
    val followedPlan: FollowedPlan,
    val timeline: List<TimelineStep>
) {
    val isOpen: Boolean get() = result == TradeResult.OPEN
}

object TradeLog {
    const val STOP_SLIP_TOLERANCE_PTS = 8.0

    private fun orderOf(type: TradeEventType): Int = when (type) {
        TradeEventType.GO -> 0
        TradeEventType.SKIP -> 1
        TradeEventType.ENTERED -> 2
        TradeEventType.ALERT -> 3
        TradeEventType.EXIT -> 4
    }

    private fun orderOf(kind: TimelineKind): Int = when (kind) {
        TimelineKind.GO -> 0
        TimelineKind.SKIP -> 1
        TimelineKind.ENTERED -> 2
        TimelineKind.ALERT -> 3
        TimelineKind.EXIT -> 4
    }

    /**
     * Build ordered [TradeRecord]s for [day] from the day's [events] and [ticks].
     * [now] is used for open trades' live pts, heldMin, and MFE/MAE upper bound.
     */
    fun build(
        day: String,
        events: List<TradeEvent>,
        ticks: List<Tick>,
        now: Long = ticks.lastOrNull()?.t ?: events.maxOfOrNull { it.at } ?: 0L
    ): List<TradeRecord> {
        if (events.isEmpty()) return emptyList()

        val sortedEvents = events.sortedWith(compareBy<TradeEvent>({ it.at }, { orderOf(it.type) }))
        val sortedTicks = ticks.sortedBy { it.t }
        val goEvents = sortedEvents.filterIsInstance<TradeEvent.Go>()
        val enteredCount = sortedEvents.count { it is TradeEvent.Entered }
        val oneTradeADay = enteredCount <= 1

        data class RawTrade(
            val entered: TradeEvent.Entered,
            val go: TradeEvent.Go?,
            val alerts: MutableList<TradeEvent.Alert> = ArrayList(),
            var exit: TradeEvent.Exit? = null
        )

        val rawTrades = ArrayList<RawTrade>()
        var current: RawTrade? = null

        for (ev in sortedEvents) {
            when (ev) {
                is TradeEvent.Go -> Unit
                is TradeEvent.Skip -> Unit
                is TradeEvent.Entered -> {
                    val matchedGo = findMatchingGo(ev, goEvents)
                    val trade = RawTrade(ev, matchedGo)
                    rawTrades.add(trade)
                    current = trade
                }
                is TradeEvent.Alert -> {
                    current?.let { if (it.exit == null) it.alerts.add(ev) }
                }
                is TradeEvent.Exit -> {
                    current?.let {
                        if (it.exit == null) {
                            it.exit = ev
                            current = null
                        }
                    }
                }
            }
        }

        return rawTrades.map { raw ->
            toRecord(day, raw.entered, raw.go, raw.alerts, raw.exit, sortedTicks, now, oneTradeADay)
        }
    }

    private fun findMatchingGo(entered: TradeEvent.Entered, goEvents: List<TradeEvent.Go>): TradeEvent.Go? {
        if (goEvents.isEmpty()) return null
        entered.goBarAt?.let { barAt ->
            goEvents.firstOrNull { it.barAt == barAt }?.let { return it }
        }
        return goEvents.lastOrNull { it.side == entered.side && it.barAt <= entered.at }
            ?: goEvents.firstOrNull { it.barAt <= entered.at }
    }

    private fun toRecord(
        day: String,
        entered: TradeEvent.Entered,
        go: TradeEvent.Go?,
        alerts: List<TradeEvent.Alert>,
        exit: TradeEvent.Exit?,
        ticks: List<Tick>,
        now: Long,
        oneTradeADay: Boolean
    ): TradeRecord {
        val side = entered.side
        val sign = if (side == Side.LONG) 1.0 else -1.0
        val entry = entered.entry?.takeIf { it.isFinite() && it > 0.0 }
        val stop = entered.stop?.takeIf { it.isFinite() && it > 0.0 }
        val target = entered.target?.takeIf { it.isFinite() && it > 0.0 }

        val endAt = exit?.at ?: now
        val heldMin = maxOf(0, ((endAt - entered.at) / 60_000L).toInt())

        val exitSpot = exit?.spot?.takeIf { it.isFinite() && it > 0.0 }
        val pts = if (exit != null && entry != null && exitSpot != null) {
            r1(sign * (exitSpot - entry))
        } else null

        val lastSpot = if (exit == null) {
            ticks.lastOrNull { it.t <= now && it.spot.isFinite() && it.spot > 0.0 }?.spot
        } else null
        val livePts = if (exit == null && entry != null && lastSpot != null) {
            r1(sign * (lastSpot - entry))
        } else null

        val mfeMae = computeExcursion(entry, sign, entered.at, endAt, exitSpot, ticks)
        val result = classifyResult(side, target, stop, alerts, exit, exitSpot)

        val inWindow: Boolean = when {
            go != null && go.side == side -> entered.at >= go.barAt && entered.at <= go.validUntil
            else -> false
        }
        val stopKept: Boolean? = if (exit != null && stop != null && exitSpot != null) {
            sign * (exitSpot - stop) >= -STOP_SLIP_TOLERANCE_PTS
        } else null

        val timeline = ArrayList<TimelineStep>()
        if (go != null) {
            timeline += TimelineStep(
                at = go.at,
                kind = TimelineKind.GO,
                label = "GO ${go.side.name}",
                text = "${go.side.name} off ${fmtIn(go.wall)} · bar ${istClock(go.barAt)} · entry ${fmtIn(go.entry)} · stop ${fmtIn(go.stop)} · target ${fmtIn(go.target)} · valid until ${istClock(go.validUntil, true)}"
            )
        }
        timeline += TimelineStep(
            at = entered.at,
            kind = TimelineKind.ENTERED,
            label = "Entered ${side.name}",
            text = buildString {
                append(entry?.let { "entry ${fmtIn(it)}" } ?: "entry ?")
                append(stop?.let { " · stop ${fmtIn(it)}" } ?: "")
                append(target?.let { " · target ${fmtIn(it)}" } ?: "")
                if (inWindow) append(" · on plan") else append(if (go != null && go.side == side) " · late entry" else " · off plan")
            },
            spot = entry
        )
        for (a in alerts) {
            timeline += TimelineStep(
                at = a.at,
                kind = TimelineKind.ALERT,
                label = alertLabel(a.kind),
                text = a.text.ifBlank { alertLabel(a.kind) },
                spot = a.spot,
                alertKind = a.kind
            )
        }
        if (exit != null) {
            val ptsTxt = pts?.let { " (${signed(it)} pts)" } ?: ""
            val spotTxt = exitSpot?.let { "Nifty ${fmtIn(it)}" } ?: "exit"
            timeline += TimelineStep(
                at = exit.at,
                kind = TimelineKind.EXIT,
                label = "Exit · ${result.name}",
                text = "$spotTxt$ptsTxt · ${exit.reason}",
                spot = exitSpot
            )
        }
        timeline.sortWith(compareBy<TimelineStep>({ it.at }, { orderOf(it.kind) }))

        return TradeRecord(
            day = day,
            side = side,
            entry = entry,
            stop = stop,
            target = target,
            goBarAt = entered.goBarAt ?: go?.barAt,
            enteredAt = entered.at,
            exitedAt = exit?.at,
            exitSpot = exitSpot,
            exitReason = exit?.reason,
            pts = pts,
            livePts = livePts,
            result = result,
            heldMin = heldMin,
            mfe = mfeMae?.first,
            mae = mfeMae?.second,
            followedPlan = FollowedPlan(
                inWindow = inWindow,
                stopKept = stopKept,
                oneTradeADay = oneTradeADay
            ),
            timeline = timeline
        )
    }

    private fun computeExcursion(
        entry: Double?,
        sign: Double,
        startAt: Long,
        endAt: Long,
        exitSpot: Double?,
        ticks: List<Tick>
    ): Pair<Double, Double>? {
        if (entry == null) return null
        var hasSample = false
        var maxMove = 0.0
        var minMove = 0.0
        for (tk in ticks) {
            if (tk.t < startAt || tk.t > endAt) continue
            if (!tk.spot.isFinite() || tk.spot <= 0.0) continue
            val move = sign * (tk.spot - entry)
            if (!hasSample) {
                hasSample = true
                maxMove = maxOf(0.0, move)
                minMove = minOf(0.0, move)
            } else {
                if (move > maxMove) maxMove = move
                if (move < minMove) minMove = move
            }
        }
        if (exitSpot != null) {
            val move = sign * (exitSpot - entry)
            if (!hasSample) {
                hasSample = true
                maxMove = maxOf(0.0, move)
                minMove = minOf(0.0, move)
            } else {
                if (move > maxMove) maxMove = move
                if (move < minMove) minMove = move
            }
        }
        return if (hasSample) r1(maxMove) to r1(minMove) else null
    }

    private fun classifyResult(
        side: Side,
        target: Double?,
        stop: Double?,
        alerts: List<TradeEvent.Alert>,
        exit: TradeEvent.Exit?,
        exitSpot: Double?
    ): TradeResult {
        if (exit == null) return TradeResult.OPEN
        when (exit.reason.uppercase()) {
            "TARGET" -> return TradeResult.TARGET
            "STOP" -> return TradeResult.STOP
            "TIME", "TIME_EXIT" -> return TradeResult.TIME
            "MANUAL" -> return TradeResult.MANUAL
        }
        val sign = if (side == Side.LONG) 1.0 else -1.0
        if (exitSpot != null) {
            if (target != null && sign * (exitSpot - target) >= 0.0) return TradeResult.TARGET
            if (stop != null && sign * (exitSpot - stop) <= 0.0) return TradeResult.STOP
        }
        if (alerts.any { it.kind == TradeAlertKind.TIME_EXIT }) return TradeResult.TIME
        return TradeResult.MANUAL
    }

    fun alertLabel(kind: TradeAlertKind): String = when (kind) {
        TradeAlertKind.STOP_TOUCHED -> "Stop touched"
        TradeAlertKind.STOP_HIT -> "Stop hit"
        TradeAlertKind.TARGET -> "Target reached"
        TradeAlertKind.TRAIL_HIT -> "Trail hit"
        TradeAlertKind.TIME_CHECK -> "Time check"
        TradeAlertKind.TIME_EXIT -> "Time exit"
    }

    /** Signed spot points text, e.g. `+18.4` or `-9.2`. */
    fun signed(pts: Double): String {
        val v = r1(pts)
        val clean = if (v == 0.0) 0.0 else v
        return if (clean > 0) "+${num(clean)}" else num(clean)
    }

    /** Map an engine WatchAlert title to a [TradeAlertKind], or null if not a trade alert. */
    fun alertKindFromTitle(title: String): TradeAlertKind? {
        val t = title.uppercase()
        return when {
            t.startsWith("STOP TOUCHED") -> TradeAlertKind.STOP_TOUCHED
            t.startsWith("STOP HIT") -> TradeAlertKind.STOP_HIT
            t.startsWith("TRAIL HIT") -> TradeAlertKind.TRAIL_HIT
            t.startsWith("TARGET") -> TradeAlertKind.TARGET
            t.startsWith("TIME CHECK") -> TradeAlertKind.TIME_CHECK
            t.startsWith("TIME EXIT") -> TradeAlertKind.TIME_EXIT
            else -> null
        }
    }
}
