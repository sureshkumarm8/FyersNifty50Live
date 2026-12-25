package com.nifty50ops.watch.engine.manual

import com.nifty50ops.watch.engine.Bar
import com.nifty50ops.watch.engine.LadderSnap
import com.nifty50ops.watch.engine.SetupEvent
import com.nifty50ops.watch.engine.SetupState
import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.Stage
import com.nifty50ops.watch.engine.Tick
import com.nifty50ops.watch.engine.WallsAt
import com.nifty50ops.watch.engine.istMinutes
import com.nifty50ops.watch.engine.stepWallSetup
import com.nifty50ops.watch.engine.toFiveMinuteBars
import com.nifty50ops.watch.engine.toMinuteBars
import com.nifty50ops.watch.engine.wallContext

/**
 * FROZEN API of the native Manual engine. Each function is a Kotlin port of the TypeScript named in
 * its comment and must reproduce it exactly (golden-manual tests). Pure: no Android, no I/O; the clock
 * is passed in. Implementations live in this package (one file per TS module is fine).
 */
object ManualEngine {
    private const val IST = 330 * 60_000L
    private fun istWeekday(t: Long) = java.time.Instant.ofEpochMilli(t + IST).atZone(java.time.ZoneOffset.UTC).dayOfWeek.value % 7 // 0 = Sunday

    /**
     * The Manual tab pipeline at `now` from the day's ticks (scripts/exportManualGolden.ts snapshotAt:
     * runSetup + verdictAtConfirm + both side panels + deriveManualDecision + oiChange + wallHistory).
     * Returns null before there are walls / a price.
     */
    fun snapshot(
        ticks: List<Tick>, now: Long,
        tradesToday: Int = 0, maxTrades: Int = 1,
        watched: WatchedTrade? = null, guard: StopGuardState? = null, lock: DayLock? = null,
        nextOpenLabel: String = "Mon 09:15"
    ): ManualSnapshot? {
        val tk = ticks.filter { it.t <= now && istMinutes(it.t) >= 9 * 60 && istMinutes(it.t) <= 15 * 60 + 30 }
        val currentMinute = Math.floorDiv(now, 60_000L) * 60_000L
        val bars = toMinuteBars(tk).filter { istMinutes(it.t) >= 9 * 60 + 15 && it.t < currentMinute }
        val laddered = tk.filter { !it.oiLadder.isNullOrEmpty() }
        fun wallsAtT(t: Long): WallsAt? {
            val hist = ArrayList<LadderSnap>()
            var i = laddered.size - 1
            while (i >= 0 && hist.size < 20) { if (laddered[i].t <= t) hist += LadderSnap(laddered[i].t, laddered[i].oiLadder); i-- }
            if (hist.isEmpty() || t - hist[0].timestamp > 5 * 60_000L) return null
            val spot = tk.lastOrNull { it.t <= t }?.spot ?: return null
            if (spot == 0.0) return null
            val w = wallContext(hist, spot, 5)
            return WallsAt(w.floor, w.floorOIChangePct, w.ceiling, w.ceilingOIChangePct)
        }
        data class DayIn(val dayOpen: Double?, val five: List<Bar>, val adv: Double?, val dec: Double?)
        fun dayInputs(at: Long): DayIn {
            val upTo = tk.filter { it.t <= at }
            val official = upTo.lastOrNull { it.open != null && it.open > 0 }?.open
            val dayOpen = ManualDecisionPort.resolveDayOpen(official, upTo)
            val five = toFiveMinuteBars(bars.filter { it.t < at }).filter { it.t + 300_000 <= at }
            val b = upTo.lastOrNull { it.adv != null && it.dec != null && it.adv.isFinite() && it.dec.isFinite() && it.adv + it.dec > 0 }
            return DayIn(dayOpen, five, b?.adv, b?.dec)
        }
        fun panel(side: Side, at: Long, spot: Double, state: SetupState, events: List<SetupEvent>, w: WallsAt): SidePanel {
            val d = dayInputs(at)
            val ladderTicks = tk.filter { it.t <= at }.map { EntryContextPort.LadderTick(it.t, it.oiLadder) }
            val ladderNow = laddered.lastOrNull { it.t <= at }?.oiLadder
            val context = EntryContextPort.entryContext(side, at, spot, d.dayOpen, d.five, ladderTicks, if (side == Side.LONG) w.floor else w.ceiling, events, d.adv, d.dec)
            val decision = WallDecisionPort.sideDecision(side, at, spot, state, events, w, ladderNow, context,
                WallDecisionPort.Day(d.dayOpen, d.adv, d.dec, d.five.takeLast(3).map { it.c }))
            return SidePanel(context, decision)
        }
        val state = SetupState()
        val events = ArrayList<SetupEvent>()
        val rows = ArrayList<WallHistoryRow>()
        var walls: WallsAt? = null
        for (b in bars) {
            val w = wallsAtT(b.t + 59_999) ?: continue
            walls = w
            val ev = stepWallSetup(state, b, w)
            events += ev
            var verdicts: Map<Side, Verdict2>? = null
            for (e in ev) {
                if (e.stage != Stage.CONFIRMED) continue
                val d = panel(e.side, b.t + 60_000, e.spot, state, events, w).decision
                verdicts = (verdicts ?: emptyMap()) + (e.side to Verdict2(d.verdict == Verdict.GO, if (d.verdict == Verdict.GO) "panel said GO" else d.blockers.joinToString(" · ").ifEmpty { "blocked" }))
            }
            rows += ManualDecisionPort.historyRow(b, w, state, ev, verdicts)
        }
        val spot = tk.lastOrNull()?.spot ?: return null
        val wNow = walls ?: return null
        fun lastOf(side: Side) = events.lastOrNull { it.side == side }
        fun stageOf(side: Side): Stage { val tr = if (side == Side.LONG) state.long else state.short; return if (tr.stage == Stage.CONFIRMED || tr.stage == Stage.FAILED) Stage.IDLE else tr.stage }
        fun age(e: SetupEvent?): Double = if (e != null) (now - (e.t + 60_000)).toDouble() else Double.POSITIVE_INFINITY
        val word = ManualDecisionPort.deriveManualDecision(
            ManualDecisionPort.marketPhase(istMinutes(now), istWeekday(now)), spot, wNow,
            ManualDecisionPort.SideIn(stageOf(Side.LONG), lastOf(Side.LONG)), ManualDecisionPort.SideIn(stageOf(Side.SHORT), lastOf(Side.SHORT)),
            age(lastOf(Side.LONG)), age(lastOf(Side.SHORT)), tradesToday, maxTrades, watched, nextOpenLabel, guard, lock
        )
        fun finite(x: Double) = if (x.isFinite()) x.toLong() else null
        return ManualSnapshot(
            now, spot, wNow,
            panel(Side.LONG, now, spot, state, events, wNow), panel(Side.SHORT, now, spot, state, events, wNow),
            word, finite(age(lastOf(Side.LONG))), finite(age(lastOf(Side.SHORT))),
            listOf(OiWindow.M1, OiWindow.M5, OiWindow.M15, OiWindow.DAY).associateWith { ManualDecisionPort.oiChange(tk, it, now) },
            rows.lastOrNull(), rows, events.size
        )
    }

    // entryGate.ts
    fun leanWall(side: Side, entry: Double?, stop: Double?): Double? = EntryGatePort.leanWall(side, entry, stop)
    fun quickPlan(side: Side, spot: Double?, bars: List<Pair<Double, Double>> /* (h, l) */, nextWall: Double?): QuickPlan? = EntryGatePort.quickPlan(side, spot, bars, nextWall)
    fun entryGate(side: Side, now: Long, entry: Double?, stop: Double?, target: Double?, context: ContextResult,
                  ladderNow: String?, ladderAgo: String?, events: List<SetupEvent>): GateResult = EntryGatePort.entryGate(side, now, entry, stop, target, context, ladderNow, ladderAgo, events)

    // tradeTicket.ts
    fun checkTicket(t: TicketInput): TicketResult = TradePorts.checkTicket(t)

    // tradeGuard.ts
    fun stopGuard(w: WatchedTrade?, lastClosedBar: Pair<Long, Double>? /* (t, c) */, spot: Double?, now: Long): StopGuardState = TradePorts.stopGuard(w, lastClosedBar, spot, now)
    fun dayLock(today: String, record: List<DayRecordTrade>?, stopHitToday: Boolean): DayLock = TradePorts.dayLock(today, record, stopHitToday)

    // manualDecision.ts
    fun marketPhase(istMinutes: Int, weekday: Int /* 0 = Sunday */): MarketPhase = ManualDecisionPort.marketPhase(istMinutes, weekday)
    fun onTrack(trades: List<RecordTrade>, goalWinRate: Double = 75.0, sampleGoal: Int = 15): OnTrack = ManualDecisionPort.onTrack(trades, goalWinRate, sampleGoal)

    // oiChange.ts
    fun oiChange(ticks: List<Tick>, window: OiWindow, now: Long): OiChange = ManualDecisionPort.oiChange(ticks, window, now)

    // manualJournal.ts
    fun parseExecutedOrders(text: String): List<Fill> = JournalPort.parseExecutedOrders(text)
    fun pairRoundTrips(fills: List<Fill>): List<RoundTrip> = JournalPort.pairRoundTrips(fills)
    fun measureExcursion(trip: RoundTrip, day: String, ticks: List<Tick>): Excursion = JournalPort.measureExcursion(trip, day, ticks)
    fun journalRow(day: String, n: Int, trip: RoundTrip, ex: Excursion, opts: JournalOpts): String = JournalPort.journalRow(day, n, trip, ex, opts)
    fun scoreRules(trip: RoundTrip, tradeNo: Int, stop: Double?, spotIn: Double?, confirmed: Boolean?): List<RuleCheck> = JournalPort.scoreRules(trip, tradeNo, stop, spotIn, confirmed)
    fun rulesText(rules: List<RuleCheck>): String = JournalPort.rulesText(rules)
    fun stopProblem(view: Side?, spotIn: Double?, stop: Double?): String = JournalPort.stopProblem(view, spotIn, stop)
    fun missingFields(d: MissingInput): List<String> = JournalPort.missingFields(d)
}
