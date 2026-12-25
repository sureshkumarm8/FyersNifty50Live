package com.nifty50ops.watch.engine.manual

import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.Tick

/**
 * FROZEN API of the native Manual engine. Each function is a Kotlin port of the TypeScript named in
 * its comment and must reproduce it exactly (golden-manual tests). Pure: no Android, no I/O; the clock
 * is passed in. Implementations live in this package (one file per TS module is fine).
 */
object ManualEngine {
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
    ): ManualSnapshot? = TODO("agy")

    // entryGate.ts
    fun leanWall(side: Side, entry: Double?, stop: Double?): Double? = TODO("agy")
    fun quickPlan(side: Side, spot: Double?, bars: List<Pair<Double, Double>> /* (h, l) */, nextWall: Double?): QuickPlan? = TODO("agy")
    fun entryGate(side: Side, now: Long, entry: Double?, stop: Double?, target: Double?, context: ContextResult,
                  ladderNow: String?, ladderAgo: String?, events: List<com.nifty50ops.watch.engine.SetupEvent>): GateResult = TODO("agy")

    // tradeTicket.ts
    fun checkTicket(t: TicketInput): TicketResult = TODO("agy")

    // tradeGuard.ts
    fun stopGuard(w: WatchedTrade?, lastClosedBar: Pair<Long, Double>? /* (t, c) */, spot: Double?, now: Long): StopGuardState = TODO("agy")
    fun dayLock(today: String, record: List<DayRecordTrade>?, stopHitToday: Boolean): DayLock = TODO("agy")

    // manualDecision.ts
    fun marketPhase(istMinutes: Int, weekday: Int /* 0 = Sunday */): MarketPhase = TODO("agy")
    fun onTrack(trades: List<RecordTrade>, goalWinRate: Double = 75.0, sampleGoal: Int = 15): OnTrack = TODO("agy")

    // oiChange.ts
    fun oiChange(ticks: List<Tick>, window: OiWindow, now: Long): OiChange = TODO("agy")

    // manualJournal.ts
    fun parseExecutedOrders(text: String): List<Fill> = TODO("agy")
    fun pairRoundTrips(fills: List<Fill>): List<RoundTrip> = TODO("agy")
    fun measureExcursion(trip: RoundTrip, day: String, ticks: List<Tick>): Excursion = TODO("agy")
    fun journalRow(day: String, n: Int, trip: RoundTrip, ex: Excursion, opts: JournalOpts): String = TODO("agy")
    fun scoreRules(trip: RoundTrip, tradeNo: Int, stop: Double?, spotIn: Double?, confirmed: Boolean?): List<RuleCheck> = TODO("agy")
    fun rulesText(rules: List<RuleCheck>): String = TODO("agy")
    fun stopProblem(view: Side?, spotIn: Double?, stop: Double?): String = TODO("agy")
    fun missingFields(d: MissingInput): List<String> = TODO("agy")
}
