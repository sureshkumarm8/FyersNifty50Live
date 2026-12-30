package com.nifty50ops.watch.engine

/**
 * WATCHER — the phone's co-pilot: Kotlin port of the live path of ops/copilot.mjs.
 *
 *   ticks (every ~30 s) -> accepted ticks -> completed 1-min bars -> walls -> wall-setup events
 *   -> TODAY'S GO (first confirmation passing goBlockers) -> PAPER shadow (outcome for the record)
 *   -> Today's Decision, plus alerts: system live, GO, window closed, feed stopped, and the
 *      logged trade's stop / target / trail / time exit.
 *
 * Pure and single-threaded: the caller passes the clock and receives alerts through [onAlert].
 * Never places an order.
 */

enum class AlertKind { LIVE, GO, EXPIRED, FEED, TRADE }

data class WatchAlert(val kind: AlertKind, val title: String, val body: String, val urgent: Boolean, val at: Long)

data class Shadow(
    val side: Side, val wall: Double, val entry: Double, val stop: Double, val target: Double,
    val entryT: Long, val timeExitAt: Long,
    var open: Boolean = true, var result: OutcomeResult? = null, var exit: Double? = null, var exitT: Long? = null, var points: Double? = null
)

class TradeTicket(
    val loggedAt: Long, val side: Side, val entry: Double?, val stop: Double?, val target: Double?,
    var closed: Boolean = false, var targetHit: Boolean = false, var trail: Double? = null, var timeExitSent: Boolean = false
)

class Watcher(
    private val params: SetupParams = SetupParams(),
    private val onAlert: (WatchAlert) -> Unit = {}
) {
    var day: String? = null; private set
    val ticks = ArrayList<Tick>()
    val bars = ArrayList<Bar>()
    val events = ArrayList<SetupEvent>()
    var walls: WallsAt? = null; private set
    var firstGo: FirstGo? = null; private set
    var shadow: Shadow? = null; private set
    var ticket: TradeTicket? = null; private set
    var goSkippedBarAt: Long? = null; private set
    @kotlin.concurrent.Volatile var goFromRemote = false; private set
    private var setup = SetupState()
    private var lastQuoteAt = 0L
    private val raised = HashMap<String, Long>()
    private val once = HashSet<String>()
    private var replaying = false

    companion object {
        const val SESSION_FROM = 9 * 60
        const val SESSION_TO = 15 * 60 + 35
        const val SHADOW_EXIT = 15 * 60
        const val MAX_TICK_JUMP = 0.03
        fun minuteOf(t: Long) = Math.floorDiv(t, 60_000L) * 60_000L

        /** ops/copilot.mjs acceptTick: inside the session and no 3%+ jump. */
        fun acceptTick(tick: Tick, prev: Tick?): Boolean {
            if (!(tick.spot > 0)) return false
            val m = istMinutes(tick.t)
            if (m < SESSION_FROM || m > SESSION_TO) return false
            if (prev != null && Math.abs(tick.spot - prev.spot) / prev.spot > MAX_TICK_JUMP) return false
            return true
        }
    }

    private fun alert(kind: AlertKind, title: String, body: String, urgent: Boolean, now: Long, key: String? = null, everyMs: Long = 0) {
        if (replaying) return
        if (key != null) {
            val last = raised[key]
            if (last != null && now - last < everyMs) return
            raised[key] = now
        }
        onAlert(WatchAlert(kind, title, body, urgent, now))
    }

    fun resetDay(d: String) {
        day = d; ticks.clear(); bars.clear(); events.clear(); walls = null; firstGo = null; shadow = null; ticket = null
        setup = SetupState(); lastQuoteAt = 0; raised.clear(); once.clear(); goFromRemote = false; goSkippedBarAt = null
    }

    /** Rebuild a day after a restart from the saved ticks (no alerts), then continue live. */
    fun restore(saved: List<Tick>, now: Long, savedTicket: TradeTicket? = null, alertsAlreadySent: Set<String> = emptySet()) {
        replaying = true
        try {
            resetDay(istDate(now))
            for (tk in saved.sortedBy { it.t }) onTick(tk, tk.t + 3_000)
        } finally { replaying = false }
        ticket = savedTicket
        once.addAll(alertsAlreadySent)
    }

    /** Alert keys already sent today (persist them so a restart does not repeat them). */
    fun sentOnce(): Set<String> = once.toSet()

    /** One market reading. Mirrors copilot.onState for the tick part. */
    fun onTick(tick: Tick, now: Long) {
        val d = istDate(now)
        if (d != day) resetDay(d)
        if (!isTradingDay(now)) return
        if (tick.t > lastQuoteAt && istDate(tick.t) == d && acceptTick(tick, ticks.lastOrNull())) {
            lastQuoteAt = tick.t
            val prev = ticks.lastOrNull()
            ticks.add(tick)
            val m = istMinutes(now)
            if (!tick.oiLadder.isNullOrEmpty() && m >= 9 * 60 + 14 && m < Plan.GO_UNTIL_MIN && once.add("live")) {
                alert(AlertKind.LIVE, "System live ✅ watching",
                    "Nifty ${Math.round(tick.spot)}. If no GO alarm comes, there is no trade today. No \"System live\" by 09:20 = SKIP the day.", false, now)
            }
            if (prev != null && minuteOf(prev.t) != minuteOf(tick.t)) {
                val lastDone = bars.lastOrNull()?.t ?: 0L
                val cur = minuteOf(tick.t)
                for (b in toMinuteBars(ticks)) if (b.t > lastDone && b.t < cur) completeBar(b, now)
            }
        }
        val last = ticks.lastOrNull()
        if (last != null && istMinutes(now) in SESSION_FROM..SESSION_TO && Math.abs(tick.spot - last.spot) / last.spot <= MAX_TICK_JUMP) watchTrade(tick.spot, now)
    }

    private fun completeBar(bar: Bar, now: Long) {
        bars.add(bar)
        val w = wallsAt(ticks, bar.t + 59_999, bar.c)
        if (w != null) walls = w
        if (w == null) return
        for (ev in stepWallSetup(setup, bar, w, params)) {
            events.add(ev)
            if (events.size > 500) events.subList(0, events.size - 500).clear()
            if (ev.stage == Stage.CONFIRMED && ev.plan != null && firstGo == null && goBlockers(goInput(ev, bar, w)).isEmpty()) {
                val go = makeFirstGo(ev.plan, ev.t)
                firstGo = go
                if (shadow == null) shadow = Shadow(ev.plan.side, ev.plan.wall, ev.plan.entry, ev.plan.stop, ev.plan.target, ev.t, go.timeExitAt)
                // one GO alarm a day, shared with adoptGo (review fix: the local path was unguarded, so a
                // remote earlier GO arriving after the local alarm rang a second time)
                if (now <= go.validUntil && once.add("go-alert")) {
                    val d = decision(now)
                    alert(AlertKind.GO, d.title, d.lines.take(3).joinToString("\n"), true, now)
                }
            }
        }
        val s = shadow
        if (s != null && s.open && bar.t > s.entryT) stepShadow(s, bar)
    }

    /** The day-rule evidence for a confirmation on `bar` (copilot goInput). */
    private fun goInput(ev: SetupEvent, bar: Bar, w: WallsAt): GoRuleInput {
        val end = bar.t + 59_999
        var tk: Tick? = null
        for (i in ticks.indices.reversed()) if (ticks[i].t <= end) { tk = ticks[i]; break }
        var open: Double? = null
        for (i in ticks.indices.reversed()) { val x = ticks[i]; if (x.t <= end && x.open != null && x.open.isFinite()) { open = x.open; break } }
        if (open == null) open = ticks.firstOrNull()?.spot
        val five = toFiveMinuteBars(bars).filter { it.t + 300_000 <= bar.t + 60_000 }.map { it.c }
        return GoRuleInput(
            ev.side, ev.t, bar.c, open,
            tk?.adv?.takeIf { it.isFinite() }, tk?.dec?.takeIf { it.isFinite() },
            five, if (ev.side == Side.LONG) w.floorOIChangePct else w.ceilingOIChangePct
        )
    }

    private fun stepShadow(s: Shadow, bar: Bar) {
        val sign = if (s.side == Side.LONG) 1 else -1
        val hitStop = if (sign > 0) bar.l <= s.stop else bar.h >= s.stop
        val hitTarget = if (sign > 0) bar.h >= s.target else bar.l <= s.target
        val timeUp = istMinutes(bar.t) >= SHADOW_EXIT || bar.t + 60_000 >= s.timeExitAt
        if (!hitStop && !hitTarget && !timeUp) return
        val exit = if (hitStop) s.stop else if (hitTarget) s.target else bar.c
        s.open = false
        s.result = if (hitStop) OutcomeResult.STOP else if (hitTarget) OutcomeResult.TARGET else OutcomeResult.TIME
        s.exit = exit; s.exitT = bar.t; s.points = r1(sign * (exit - s.entry))
        val g = firstGo
        if (g != null && s.entryT == g.barAt) firstGo = g.copy(outcome = Outcome(s.result!!, s.points!!, bar.t))
    }

    /** The user says they entered (from the GO screen or by hand). */
    fun logTrade(side: Side, entry: Double?, stop: Double?, target: Double?, at: Long) { ticket = TradeTicket(at, side, entry, stop, target) }
    fun closeTrade() { ticket?.closed = true }

    private fun watchTrade(spot: Double, now: Long) {
        val w = ticket ?: return
        if (w.closed || !spot.isFinite()) return
        val sign = if (w.side == Side.LONG) 1 else -1
        if (w.stop != null && sign * (spot - w.stop) <= 0) {
            alert(AlertKind.TRADE, "STOP HIT · exit now", "Nifty ${num(spot)} through your stop ${num(w.stop)}. Exit without arguing.", true, now, "stop:${w.loggedAt}", 3 * 60_000L)
        }
        if (w.target != null && sign * (spot - w.target) >= 0 && !w.targetHit) {
            w.targetHit = true
            alert(AlertKind.TRADE, "TARGET reached", "Nifty ${num(spot)} at your target ${num(w.target)}. Exit, or trail from here.", true, now)
        }
        if (w.targetHit) {
            w.trail = trailLevel(w.side, bars, w.trail)
            val tr = w.trail
            if (tr != null && sign * (spot - tr) <= 0) alert(AlertKind.TRADE, "TRAIL hit · exit now", "Nifty ${num(spot)} through the trail ${num(tr)}.", true, now, "trail:${w.loggedAt}", 3 * 60_000L)
        }
        val g = firstGo
        val exitAt = if (g != null && w.side == g.side && w.loggedAt >= g.barAt) g.timeExitAt else w.loggedAt + Plan.TIME_EXIT_MS
        if (now >= exitAt && !w.timeExitSent) {
            w.timeExitSent = true
            alert(AlertKind.TRADE, "TIME EXIT · exit now", "60 minutes are up. Exit at market, then mark the trade closed.", true, now)
        }
    }

    /** Every ~30 s even without new data (copilot tickClock): window closed, feed stopped. */
    fun onClock(now: Long) {
        val d = istDate(now)
        if (d != day) resetDay(d)
        if (!isTradingDay(now)) return
        val m = istMinutes(now)
        val g = firstGo
        if (g != null && now > g.validUntil && ticket == null && goSkippedBarAt != g.barAt && once.add("expired")) {
            alert(AlertKind.EXPIRED, "GO window closed · no trade today",
                "Today's GO (${g.side} off ${num(g.wall)}) expired at ${istClock(g.validUntil)}. Skipping it is following the plan.", false, now)
        }
        if (g == null && ticket == null && m >= 9 * 60 + 15 && m <= Plan.GO_UNTIL_MIN) {
            val last = ticks.lastOrNull()
            val ageMs = if (last != null) now - last.t else Long.MAX_VALUE
            if (ageMs > 2 * 60_000L && (last != null || m >= 9 * 60 + 20)) {
                val body = if (last != null) "No price for ${Math.round(ageMs / 60_000.0)} min. No GO can be seen until the feed is live again."
                           else "No prices since the open. Check the connection and the Paytm login."
                alert(AlertKind.FEED, "Feed stopped · no alerts possible", body, false, now, "feed", 15 * 60_000L)
            }
        }
        val t = ticket
        if (t != null) ticks.lastOrNull()?.let { watchTrade(it.spot, now) }
    }

    /** Today's decision: on the first GO only (later panel GOs are for the record, PanelGos). */
    fun decision(now: Long): DayDecision {
        val go = firstGo
        val last = ticks.lastOrNull()
        val t = ticket
        return decide(DecisionInput(
            now = now, tradingDay = isTradingDay(now), lastTickAt = last?.t, spot = last?.spot, firstGo = go,
            ticket = t?.let { TicketView(it.loggedAt, it.side, it.entry, it.stop, it.target, it.closed) }
        ))
    }

    /**
     * Rule 1: Adopt a GO from the network if we have no GO, or the incoming barAt is earlier.
     * Returns true if adopted (then goFromRemote = true). Re-derives the shadow by stepping it over bars with t > barAt.
     * Raises the GO alert if now ≤ validUntil and no GO alert was raised today (using ONE shared "go-alert" key).
     */
    fun adoptGo(side: Side, wall: Double, entry: Double, stop: Double, target: Double, barAt: Long, now: Long): Boolean {
        val current = firstGo
        if (current != null && current.barAt <= barAt) return false  // keep ours if equal or earlier
        val plan = SetupPlan(side, wall, entry, stop, target, false, false, null, 0.0, 0.0, null, true)
        val adopted = makeFirstGo(plan, barAt)
        goFromRemote = true  // today's GO is now the remote one (also when it replaced a later local GO)
        firstGo = adopted
        shadow = Shadow(side, wall, entry, stop, target, barAt, adopted.timeExitAt)
        // re-derive shadow by stepping it over bars after barAt
        for (bar in bars) {
            if (bar.t > barAt && shadow?.open == true) stepShadow(shadow!!, bar)
        }
        // raise alert only once per day, using shared "go-alert" key for both local and remote
        if (now <= adopted.validUntil && once.add("go-alert")) {
            val d = decision(now)
            alert(AlertKind.GO, d.title, d.lines.take(3).joinToString("\n"), true, now)
        }
        return true
    }

    /** A once-a-day flag persisted with the alerts (sentOnce/restore), e.g. "sync-go". True the first time. */
    fun markOnce(key: String): Boolean = once.add(key)

    /**
     * Rule 2: Adopt a TRADE_OPEN from the network. If we have no ticket, or ours has a different (older)
     * loggedAt, adopt it. Same loggedAt → no-op. Returns true if adopted.
     */
    fun adoptTicket(side: Side, entry: Double?, stop: Double?, target: Double?, loggedAt: Long): Boolean {
        val current = ticket
        if (current != null && current.loggedAt == loggedAt) return false  // exact same trade
        if (current != null && current.loggedAt > loggedAt) return false  // ours is newer
        ticket = TradeTicket(loggedAt, side, entry, stop, target)
        return true
    }

    /**
     * Rule 3: Close the ticket whose loggedAt matches. Returns true if closed, false if not found or already closed.
     */
    fun closeTicketAt(loggedAt: Long): Boolean {
        val t = ticket ?: return false
        if (t.loggedAt != loggedAt) return false  // not our ticket
        t.closed = true
        return true
    }

    // ---------- v1.2 autonomous agent additions (pure Kotlin) ----------

    /**
     * Record that the trader skipped today's GO. One choice per GO: rejected if a trade
     * is already logged or this GO was already skipped.
     */
    fun skipGo(barAt: Long? = firstGo?.barAt): Boolean {
        val g = firstGo ?: return false
        if (ticket != null) return false
        if (goSkippedBarAt != null) return false
        val targetBar = barAt ?: g.barAt
        if (g.barAt != targetBar) return false
        goSkippedBarAt = targetBar
        return true
    }

    /** Restore a persisted GO skip after process restart. */
    fun restoreGoSkip(barAt: Long?) {
        goSkippedBarAt = barAt
    }
}

