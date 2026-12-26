package com.nifty50ops.watch.engine.manual

import com.nifty50ops.watch.engine.Math
import com.nifty50ops.watch.engine.Bar
import com.nifty50ops.watch.engine.SetupEvent
import com.nifty50ops.watch.engine.SetupState
import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.Stage
import com.nifty50ops.watch.engine.Tick
import com.nifty50ops.watch.engine.WallsAt
import com.nifty50ops.watch.engine.fmtIn
import com.nifty50ops.watch.engine.istMinutes
import com.nifty50ops.watch.engine.num
import com.nifty50ops.watch.engine.parseOiLadder

/** Ports of services/oiChange.ts, wallHistory.ts, dayOpen.ts (resolveDayOpen) and manualDecision.ts. */
internal object ManualDecisionPort {
    // ---- dayOpen.ts
    private const val OPEN_SEEN_UNTIL_MIN = 9 * 60 + 17
    fun resolveDayOpen(official: Double?, ticks: List<Tick>): Double? {
        if (official != null && official.isFinite() && official > 0) return official
        val first = ticks.firstOrNull { istMinutes(it.t) >= 9 * 60 + 15 } ?: return null
        return if (istMinutes(first.t) < OPEN_SEEN_UNTIL_MIN) first.spot else null
    }

    // ---- oiChange.ts
    fun oiChange(ticks: List<Tick>, window: OiWindow, now: Long): OiChange {
        val lad = ticks.filter { !it.oiLadder.isNullOrEmpty() && it.t <= now }
        val cur = lad.lastOrNull() ?: return OiChange(emptyList(), null, null)
        var base: Tick? = null
        if (window.ms == null) base = lad.firstOrNull { istMinutes(it.t) >= 9 * 60 + 15 }
        else for (i in lad.indices.reversed()) if (lad[i].t <= cur.t - window.ms) { base = lad[i]; break }
        if (base != null && base.t >= cur.t) base = null
        val then = parseOiLadder(base?.oiLadder).associateBy { it.strike }
        val rows = parseOiLadder(cur.oiLadder).map { r -> val b = then[r.strike]; OiChangeRow(r.strike, r.putOI, r.callOI, b?.putOI, b?.callOI) }
        return OiChange(rows, base?.t, cur.t)
    }

    // ---- wallHistory.ts
    fun shownStage(after: Stage, events: List<SetupEvent>, side: Side): Stage {
        val mine = events.filter { it.side == side }
        if (mine.any { it.stage == Stage.FAILED }) return Stage.FAILED
        if (mine.any { it.stage == Stage.CONFIRMED }) return Stage.CONFIRMED
        return after
    }
    fun historyRow(bar: Bar, walls: WallsAt, state: SetupState, events: List<SetupEvent>, verdicts: Map<Side, Verdict2>? = null) = WallHistoryRow(
        bar.t, bar.o, bar.h, bar.l, bar.c, bar.n, walls.floor, walls.ceiling, walls.floorOIChangePct, walls.ceilingOIChangePct,
        shownStage(state.long.stage, events, Side.LONG), shownStage(state.short.stage, events, Side.SHORT), events, verdicts
    )

    // ---- manualDecision.ts
    fun marketPhase(istMin: Int, weekday: Int): MarketPhase {
        if (weekday == 0 || weekday == 6) return MarketPhase.CLOSED
        if (istMin < 9 * 60 || istMin > 15 * 60 + 30) return MarketPhase.CLOSED
        if (istMin < 9 * 60 + 15) return MarketPhase.PRE_OPEN
        if (istMin < 9 * 60 + 30) return MarketPhase.OPENING
        if (istMin < 14 * 60 + 45) return MarketPhase.WINDOW
        return MarketPhase.LATE
    }

    data class SideIn(val stage: Stage, val last: SetupEvent?)
    private const val RECENT = 4 * 60_000.0

    fun deriveManualDecision(
        phase: MarketPhase, spot: Double?, walls: WallsAt?, long: SideIn, short: SideIn, ageLong: Double, ageShort: Double,
        tradesToday: Int, maxTrades: Int, watched: WatchedTrade?, nextOpenLabel: String, guard: StopGuardState?, lock: DayLock?
    ): ManualDecision {
        fun n(x: Double) = fmtIn(x)
        if (phase == MarketPhase.CLOSED) return ManualDecision("MARKET CLOSED", "slate", "Review mode. $nextOpenLabel. Use your record and lessons below to prepare.", null)
        if (watched != null && guard?.state == "STOP_HIT") return ManualDecision("STOP HIT", "rose", guard.message, null)
        if (watched != null && spot != null) {
            val sign = if (watched.side == Side.LONG) 1 else -1
            val pts = watched.entry?.let { Math.round(sign * (spot - it)) }
            val toStop = watched.stop?.let { Math.round(sign * (spot - it)) }
            val toTarget = watched.target?.let { Math.round(sign * (it - spot)) }
            if (guard?.state == "STOP_TOUCHED") return ManualDecision("IN TRADE", "amber", guard.message, null)
            if (guard?.state == "TIME_CHECK") return ManualDecision("IN TRADE", "amber", guard.message, null)
            return ManualDecision("IN TRADE", "violet",
                "${watched.side.name} ${if (pts != null) "${if (pts >= 0) "+" else ""}$pts pts" else ""} · ${if (toStop != null) "$toStop pts above your stop" else "no stop logged"} · ${if (toTarget != null) "$toTarget pts to target" else "no target logged"}. Exit at your levels, without arguing.", null)
        }
        if (lock?.locked == true) return ManualDecision("DAY CLOSED", "rose", lock.reason, null)
        if (tradesToday >= maxTrades) return ManualDecision("DONE FOR TODAY", "emerald", "$tradesToday/$maxTrades trade taken. Your system stops here; save the trade in the journal below.", null)
        if (phase == MarketPhase.PRE_OPEN) return ManualDecision("PREPARE", "sky", "Pre-open. Read the walls and the plan; nothing is entered before 09:15.", null)
        if (spot == null || walls == null) return ManualDecision("NO DATA", "amber", "No live price or OI ladder yet. Check the token and that the app tab is open.", null)

        data class S(val name: Side, val wall: Double?, val chg: Double?, val s: SideIn, val age: Double)
        val sides = listOf(S(Side.LONG, walls.floor, walls.floorOIChangePct, long, ageLong), S(Side.SHORT, walls.ceiling, walls.ceilingOIChangePct, short, ageShort))
        val conf = sides.firstOrNull { it.s.last?.stage == Stage.CONFIRMED && it.age <= RECENT && it.s.last.plan != null }
        if (conf != null) {
            val p = conf.s.last!!.plan!!
            val room = p.room?.let { num(it) } ?: "?"
            val issues = listOfNotNull(if (!p.roomOk) "only $room pts of room" else null, if (p.wallDefended == false) "writers are leaving the wall" else null)
            val levels = "entry ~${n(p.entry)}, stop ${n(p.stop)}, target ${n(p.target)}, room $room"
            if (issues.isNotEmpty()) return ManualDecision("CAUTION", "amber", "${conf.name.name} setup at ${n(p.wall)} confirmed, but ${issues.joinToString(" and ")}. $levels.", p)
            val early = if (phase == MarketPhase.OPENING) " It is still the opening 15 minutes." else if (phase == MarketPhase.LATE) " Late session: smaller moves." else ""
            return ManualDecision("SETUP CONFIRMED", "emerald", "${conf.name.name} off ${n(p.wall)}: $levels. Your call: run the 5-line checklist.$early", p)
        }
        val failed = sides.firstOrNull { it.s.last?.stage == Stage.FAILED && it.age <= RECENT }
        if (failed != null) return ManualDecision("WALL FAILED", "rose", "${n(failed.s.last!!.wall)} broke (${failed.s.last.note}). No ${failed.name.name} here; wait for the next wall to hold.", null)
        val watching = sides.firstOrNull { it.s.stage in setOf(Stage.AT_WALL, Stage.STALLING, Stage.TURNING) }
        if (watching != null && watching.wall != null) {
            val away = Math.round(Math.abs(spot - watching.wall))
            val next = when (watching.s.stage) {
                Stage.TURNING -> {
                    val lvl = Regex("break level (\\d+)").find(watching.s.last?.note ?: "")?.groupValues?.get(1)?.toDouble() ?: watching.wall
                    "turning: wait for a close through ~${n(lvl)}"
                }
                Stage.STALLING -> "the move is stalling: wait for a ${if (watching.name == Side.LONG) "higher low" else "lower high"}"
                else -> "still moving into it: let it stall first"
            }
            val writers = if (watching.chg == null) "" else ", writers ${if (watching.chg > 0) "+" else ""}${num(watching.chg)}%"
            return ManualDecision("WATCH", "sky", "Price at the ${n(watching.wall)} ${if (watching.name == Side.LONG) "floor" else "ceiling"} ($away pts$writers): $next.", null)
        }
        val toFloor = walls.floor?.let { Math.round(spot - it) }
        val toCeil = walls.ceiling?.let { Math.round(it - spot) }
        val opening = if (phase == MarketPhase.OPENING) " Opening 15 minutes: watch only." else ""
        return ManualDecision("WAIT", "slate", "Mid-range: ${toFloor ?: "?"} pts to the floor, ${toCeil ?: "?"} to the ceiling. No setup.$opening", null)
    }

    fun onTrack(trades: List<RecordTrade>, goalWinRate: Double, sampleGoal: Int): OnTrack {
        fun money(t: RecordTrade) = t.net ?: t.gross ?: 0.0
        val wins = trades.count { money(it) > 0 }
        val winRate = if (trades.isNotEmpty()) Math.round(wins.toDouble() / trades.size * 100).toDouble() else null
        val kept = trades.sumOf { it.rulesKept }
        val broken = trades.sumOf { it.rulesBroken }
        val rulesPct = if (kept + broken > 0) Math.round(kept.toDouble() / (kept + broken) * 100).toDouble() else null
        val pts = trades.mapNotNull { it.spotPts }
        val counts = LinkedHashMap<String, Int>()
        trades.forEach { t -> (t.brokenRules ?: emptyList()).forEach { r -> counts[r] = (counts[r] ?: 0) + 1 } }
        trades.forEach { t -> if (t.exitDriver == "GREED" || t.exitDriver == "FEAR") { val k = "exit by ${t.exitDriver.lowercase()}"; counts[k] = (counts[k] ?: 0) + 1 } }
        val workOn = counts.entries.sortedByDescending { it.value }.map { it.key }.take(4)
        val thin = trades.size < sampleGoal
        var tone = "slate"
        var verdict = "No trades recorded yet."
        if (trades.isNotEmpty()) {
            val winsOk = (winRate ?: 0.0) >= goalWinRate
            val rulesOk = (rulesPct ?: 0.0) >= 80
            tone = if (winsOk && rulesOk) "emerald" else if (winsOk || rulesOk) "amber" else "rose"
            verdict = "${if (winsOk) "On track" else "Below goal"} on results (${num(winRate!!)}% vs ${num(goalWinRate)}%)" +
                (if (rulesPct != null) ", rules kept ${num(rulesPct)}%" else "") + "." +
                (if (thin) " ${trades.size} of $sampleGoal trades: too few to judge the system yet." else "")
        }
        return OnTrack(
            trades.size, wins, winRate, Math.round(trades.sumOf { money(it) } * 100) / 100.0, trades.all { it.net != null },
            rulesPct, if (pts.isNotEmpty()) Math.round(pts.sum() / pts.size).toDouble() else null, sampleGoal, workOn, verdict, tone
        )
    }
}
