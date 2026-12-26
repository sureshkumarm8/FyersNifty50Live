package com.nifty50ops.watch.engine.manual

import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.Stage
import com.nifty50ops.watch.engine.Tick
import com.nifty50ops.watch.engine.fmtIn
import com.nifty50ops.watch.engine.istClock
import com.nifty50ops.watch.engine.istMinutes
import com.nifty50ops.watch.engine.parseOiLadder
import com.nifty50ops.watch.engine.toMinuteBars
import com.nifty50ops.watch.engine.wallsAt
import kotlin.math.abs
import kotlin.math.roundToLong

/**
 * PRE-TRADE ROUTINE — TradingJournal/pre-trade-routine.md as an engine. Native-only (no TypeScript twin).
 *
 *   09:15–09:20  WATCH      the 5-min range forms; no orders
 *   09:20–09:25  SCENARIOS  a BULL and a BEAR scenario, frozen at 09:20 (preparation, never entries)
 *   09:25        BIAS       5 checks score one side; 4–5 vs 0–1 picks it, anything else is NONE
 *   09:30                   rescored only if 09:25 was NONE
 *   09:45                   rescored once; only a clear score the other way changes the side
 *
 * Pure: no Android, no I/O; the clock is passed in. Advisory only.
 */
enum class Bias { BULL, BEAR, NONE }
enum class RoutinePhase { PRE_OPEN, WATCH, SCENARIOS, BIAS }

data class OpeningRange(val open: Double, val high: Double, val low: Double, val bars: Int, val breadthOpen: String?, val breadth920: String?)

data class Scenario(
    val bias: Bias, val ifLine: String, val confirms: List<String>,
    val invalidAt: Double, val invalidLine: String, val target: Double?, val roomPts: Double?, val roomLine: String
)

/** id ∈ range|walls|breadth|writers|setup */
data class BiasCheck(val id: String, val label: String, val lean: Bias, val detail: String)
data class BiasRead(val at: Long, val checks: List<BiasCheck>, val bull: Int, val bear: Int, val bias: Bias)

data class PreTradeState(
    val phase: RoutinePhase,
    val range: OpeningRange?,
    val floor: Double?, val floorPutL: Double?, val ceiling: Double?, val ceilingCallL: Double?,
    val bull: Scenario?, val bear: Scenario?,
    /** the checkpoint reads taken so far (09:25, 09:30 if needed, 09:45) */
    val reads: List<BiasRead>,
    /** the side in force now; null before 09:25 */
    val bias: Bias?, val biasAt: Long?,
    /** a CONFIRMED setup against the bias (or while NONE) before 09:45: skip, not a flip */
    val counter: String?,
    val headline: String, val line: String
)

object PreTradeRoutine {
    private const val IST = 330 * 60_000L
    private const val DAY = 86_400_000L
    private const val MIN = 60_000L
    const val BREADTH_SHARE = 0.6
    const val WRITERS_LAKH = 5.0
    const val FAIL_BUFFER = 5.0

    private fun at(now: Long, h: Int, m: Int): Long = now - (now + IST).mod(DAY) + (h * 60 + m) * MIN
    private fun r1(x: Double) = (x * 10).roundToLong() / 10.0
    private fun lakh(x: Double) = r1(x / 1e5)

    private fun breadthAt(ticks: List<Tick>, t: Long): Pair<Double, Double>? =
        ticks.lastOrNull { it.t <= t && it.adv != null && it.dec != null && it.adv.isFinite() && it.dec.isFinite() && it.adv + it.dec > 0 }?.let { it.adv!! to it.dec!! }
    private fun breadthText(b: Pair<Double, Double>?) = b?.let { "${fmtIn(it.first)} up / ${fmtIn(it.second)} down" }

    /**
     * The routine at `now` from the day's ticks and the Manual wall-history rows (setup events).
     * Returns null on a day with no bars at or after 09:15 yet past 09:15 (no data).
     */
    fun read(ticks: List<Tick>, rows: List<WallHistoryRow>, now: Long): PreTradeState? {
        val m = istMinutes(now)
        val t915 = at(now, 9, 15); val t920 = at(now, 9, 20); val t925 = at(now, 9, 25); val t930 = at(now, 9, 30); val t945 = at(now, 9, 45)
        if (m < 9 * 60 + 15) return PreTradeState(RoutinePhase.PRE_OPEN, null, null, null, null, null, null, null, emptyList(), null, null, null,
            "WATCH FROM 09:15", "Watch the first 5 minutes. No orders. Both scenarios are written at 09:20.")
        val day = ticks.filter { it.t in t915 - 15 * MIN..now }
        val bars = toMinuteBars(day).filter { it.t >= t915 && it.t + MIN <= minOf(now, t920) }
        if (bars.isEmpty()) return PreTradeState(RoutinePhase.WATCH, null, null, null, null, null, null, null, emptyList(), null, null, null,
            "WATCH ONLY", "Waiting for the first 1-min bar.")
        val official = day.lastOrNull { it.t <= minOf(now, t920) && it.open != null && it.open > 0 }?.open
        val range = OpeningRange(official ?: bars.first().o, bars.maxOf { it.h }, bars.minOf { it.l }, bars.size,
            breadthText(breadthAt(day, t915 + 30_000)), breadthText(breadthAt(day, t920)))
        if (now < t920) return PreTradeState(RoutinePhase.WATCH, range, null, null, null, null, null, null, emptyList(), null, null, null,
            "WATCH ONLY · ${istClock(now)}", "Range so far ${fmtIn(range.low)}–${fmtIn(range.high)}. No orders. Scenarios at 09:20.")

        // ---- 09:20 scenarios, frozen
        val spot920 = day.lastOrNull { it.t <= t920 }?.spot ?: bars.last().c
        val w = wallsAt(day, t920, spot920)
        val ladder920 = parseOiLadder(day.lastOrNull { it.t <= t920 && !it.oiLadder.isNullOrEmpty() }?.oiLadder)
        val floor = w?.floor; val ceiling = w?.ceiling
        val floorPutL = floor?.let { f -> ladder920.firstOrNull { it.strike == f }?.putOI?.let(::lakh) }
        val ceilingCallL = ceiling?.let { c -> ladder920.firstOrNull { it.strike == c }?.callOI?.let(::lakh) }
        val (bull, bear) = scenarios(range, floor, ceiling)

        if (now < t925) return PreTradeState(RoutinePhase.SCENARIOS, range, floor, floorPutL, ceiling, ceilingCallL, bull, bear, emptyList(), null, null,
            counterBefore(rows, t920, now), "BOTH SIDES · NOT ENTRIES", "Read both. Name the side you're hoping for, then let 09:25 decide.")

        // ---- checkpoints
        val reads = ArrayList<BiasRead>()
        val r925 = score(day, rows, range, t925).also { reads += it }
        var bias = r925.bias; var biasAt = t925
        if (bias == Bias.NONE && now >= t930) { val r = score(day, rows, range, t930); reads += r; bias = r.bias; biasAt = t930 }
        if (now >= t945) {
            val r = score(day, rows, range, t945); reads += r
            if (r.bias != Bias.NONE && r.bias != bias) { bias = r.bias; biasAt = t945 }
        }
        val counter = if (now < t945) counterAfter(rows, bias, biasAt, minOf(now, t945)) else null
        val set = reads.last { it.at == biasAt }
        val headline = when (bias) {
            Bias.BULL -> "BIAS: BULL (${set.bull}/${set.bear} at ${istClock(biasAt)})"
            Bias.BEAR -> "BIAS: BEAR (${set.bear}/${set.bull} at ${istClock(biasAt)})"
            Bias.NONE -> "BIAS: NONE (${set.bull} bull / ${set.bear} bear)"
        }
        val line = when {
            bias == Bias.NONE && now < t930 -> "Mixed read. Wait; rescore at 09:30."
            bias == Bias.NONE && now < t945 -> "Still mixed. Stand aside; rescore at 09:45 or skip the day."
            bias == Bias.NONE -> "No side today unless a confirmed setup lines up with a clear score. Skipping is fine."
            now < t945 -> "Only ${if (bias == Bias.BULL) "LONG" else "SHORT"} setups until 09:45. The other side is closed: skip, not a flip."
            else -> "${if (bias == Bias.BULL) "LONG" else "SHORT"} side after the 09:45 rescore. Entry still needs a CONFIRMED setup."
        }
        return PreTradeState(RoutinePhase.BIAS, range, floor, floorPutL, ceiling, ceilingCallL, bull, bear, reads, bias, biasAt, counter, headline, line)
    }

    private fun scenarios(r: OpeningRange, floor: Double?, ceiling: Double?): Pair<Scenario, Scenario> {
        // a floor/ceiling more than 30 pts outside the 5-min range is too far to define the scenario: use the range edge
        val support = floor?.takeIf { it >= r.low - 30 }
        val resist = ceiling?.takeIf { it <= r.high + 30 }
        val bullInvalid = (support ?: r.low) - FAIL_BUFFER
        val bearInvalid = (resist ?: r.high) + FAIL_BUFFER
        fun room(from: Double, to: Double?) = to?.let { r1(abs(it - from)) }
        val bullTarget = ceiling?.takeIf { it > r.high }
        val bearTarget = floor?.takeIf { it < r.low }
        val bull = Scenario(Bias.BULL,
            if (support != null) "holds the ${fmtIn(support)} floor, or breaks above the 5-min high ${fmtIn(r.high)}" else "breaks above the 5-min high ${fmtIn(r.high)}",
            listOf("app LONG CONFIRMED", "breadth ≥ ${(BREADTH_SHARE * 100).toInt()}% up", if (floor != null) "put writers adding at ${fmtIn(floor)}" else "put writers adding at the floor"),
            bullInvalid, "1-min close below ${fmtIn(bullInvalid)}", bullTarget, room(r.high, bullTarget),
            bullTarget?.let { "${fmtIn(r.high)} → ${fmtIn(it)} (${fmtIn(room(r.high, it))} pts, ceiling)" } ?: "no ceiling above the range in the ladder")
        val bear = Scenario(Bias.BEAR,
            if (resist != null) "rejects the ${fmtIn(resist)} ceiling, or breaks below the 5-min low ${fmtIn(r.low)}" else "breaks below the 5-min low ${fmtIn(r.low)}",
            listOf("app SHORT CONFIRMED", "breadth ≥ ${(BREADTH_SHARE * 100).toInt()}% down", if (ceiling != null) "call writers adding at ${fmtIn(ceiling)}" else "call writers adding at the ceiling"),
            bearInvalid, "1-min close above ${fmtIn(bearInvalid)}", bearTarget, room(r.low, bearTarget),
            bearTarget?.let { "${fmtIn(r.low)} → ${fmtIn(it)} (${fmtIn(room(r.low, it))} pts, floor)" } ?: "no floor below the range in the ladder")
        return bull to bear
    }

    /** The five checks at checkpoint `t`, from closed bars / ticks / events up to `t` only. */
    fun score(ticks: List<Tick>, rows: List<WallHistoryRow>, range: OpeningRange, t: Long): BiasRead {
        val checks = ArrayList<BiasCheck>()
        val closed = toMinuteBars(ticks.filter { it.t < t }).lastOrNull { it.t + MIN <= t }
        checks += if (closed == null) BiasCheck("range", "Price vs 5-min range", Bias.NONE, "No closed bar.")
        else {
            val c = closed.c
            val lean = if (c > range.high) Bias.BULL else if (c < range.low) Bias.BEAR else Bias.NONE
            BiasCheck("range", "Price vs 5-min range", lean, "Close ${fmtIn(c)} vs ${fmtIn(range.low)}–${fmtIn(range.high)}" +
                when (lean) { Bias.BULL -> ": above"; Bias.BEAR -> ": below"; Bias.NONE -> ": inside" })
        }
        val upTo = rows.filter { it.t + MIN <= t }
        val events = upTo.flatMap { it.events }
        val failed = events.lastOrNull { it.stage == Stage.FAILED }
        checks += when (failed?.side) {
            Side.LONG -> BiasCheck("walls", "Walls", Bias.BEAR, "Floor ${fmtIn(failed.wall)} FAILED at ${istClock(failed.t)}")
            Side.SHORT -> BiasCheck("walls", "Walls", Bias.BULL, "Ceiling ${fmtIn(failed.wall)} broken at ${istClock(failed.t)}")
            null -> BiasCheck("walls", "Walls", Bias.NONE, "No wall has failed yet.")
        }
        val b = breadthAt(ticks, t)
        checks += if (b == null) BiasCheck("breadth", "Breadth", Bias.NONE, "No breadth data.")
        else {
            val share = b.first / (b.first + b.second)
            BiasCheck("breadth", "Breadth", if (share >= BREADTH_SHARE) Bias.BULL else if (share <= 1 - BREADTH_SHARE) Bias.BEAR else Bias.NONE, breadthText(b)!!)
        }
        checks += writers(ticks, t)
        val conf = events.lastOrNull { it.stage == Stage.CONFIRMED }
        checks += when (conf?.side) {
            Side.LONG -> BiasCheck("setup", "App setup", Bias.BULL, "LONG off ${fmtIn(conf.wall)} confirmed ${istClock(conf.t + MIN)}")
            Side.SHORT -> BiasCheck("setup", "App setup", Bias.BEAR, "SHORT off ${fmtIn(conf.wall)} confirmed ${istClock(conf.t + MIN)}")
            null -> BiasCheck("setup", "App setup", Bias.NONE, "No confirmed setup yet.")
        }
        val bull = checks.count { it.lean == Bias.BULL }; val bear = checks.count { it.lean == Bias.BEAR }
        val bias = if (bull >= 4 && bear <= 1) Bias.BULL else if (bear >= 4 && bull <= 1) Bias.BEAR else Bias.NONE
        return BiasRead(t, checks, bull, bear, bias)
    }

    /** Put writers at the floor vs call writers at the ceiling over the last 10 minutes (walls in force at t). */
    private fun writers(ticks: List<Tick>, t: Long): BiasCheck {
        val lad = ticks.filter { it.t <= t && !it.oiLadder.isNullOrEmpty() }
        val now = lad.lastOrNull(); val spot = ticks.lastOrNull { it.t <= t }?.spot
        val w = if (now != null && spot != null) wallsAt(ticks, t, spot) else null
        if (now == null || w == null) return BiasCheck("writers", "Writers (10 min)", Bias.NONE, "No OI ladder.")
        val then = lad.lastOrNull { it.t <= t - 10 * MIN } ?: lad.first()
        if (then === now) return BiasCheck("writers", "Writers (10 min)", Bias.NONE, "One ladder only.")
        val a = parseOiLadder(now.oiLadder); val z = parseOiLadder(then.oiLadder)
        // lakh added, not %: the pre-open ladder is thin, so a % change off it means little
        fun added(strike: Double?, put: Boolean): Double? {
            strike ?: return null
            val n = a.firstOrNull { it.strike == strike }?.let { if (put) it.putOI else it.callOI }?.takeIf { it.isFinite() } ?: return null
            val o = z.firstOrNull { it.strike == strike }?.let { if (put) it.putOI else it.callOI }?.takeIf { it.isFinite() } ?: 0.0
            return lakh(n - o)
        }
        val fp = added(w.floor, true); val cp = added(w.ceiling, false)
        fun s(x: Double?) = x?.let { "${if (it > 0) "+" else ""}${com.nifty50ops.watch.engine.num(it)} L" } ?: "?"
        val lean = when {
            fp != null && fp >= WRITERS_LAKH && (cp == null || fp > cp) -> Bias.BULL
            cp != null && cp >= WRITERS_LAKH && (fp == null || cp > fp) -> Bias.BEAR
            else -> Bias.NONE
        }
        return BiasCheck("writers", "Writers (since ${istClock(then.t)})", lean,
            "Puts at ${w.floor?.let { fmtIn(it) } ?: "—"} ${s(fp)} · calls at ${w.ceiling?.let { fmtIn(it) } ?: "—"} ${s(cp)}")
    }

    private fun confirmedBetween(rows: List<WallHistoryRow>, from: Long, to: Long) =
        rows.flatMap { it.events }.filter { it.stage == Stage.CONFIRMED && it.t + MIN > from && it.t + MIN <= to }

    private fun counterBefore(rows: List<WallHistoryRow>, from: Long, now: Long): String? =
        confirmedBetween(rows, from, now).lastOrNull()?.let { "${it.side.name} CONFIRMED ${istClock(it.t + MIN)} before 09:25: a scenario point, not an entry. Wait for the bias." }

    private fun counterAfter(rows: List<WallHistoryRow>, bias: Bias, biasAt: Long, to: Long): String? {
        val against = confirmedBetween(rows, biasAt, to).lastOrNull { bias == Bias.NONE || (if (bias == Bias.BULL) it.side == Side.SHORT else it.side == Side.LONG) } ?: return null
        return if (bias == Bias.NONE) "${against.side.name} CONFIRMED ${istClock(against.t + MIN)} with no bias picked: skip."
        else "${against.side.name} CONFIRMED ${istClock(against.t + MIN)} against your $bias bias: skip, not a flip."
    }

    /** Plan-the-trade warning for a side vs the routine's bias (null = no conflict). */
    fun sideWarning(state: PreTradeState?, side: Side): String? {
        val bias = state?.bias ?: return if (state?.phase == RoutinePhase.SCENARIOS || state?.phase == RoutinePhase.WATCH) "Before 09:25: scenarios are not entries." else null
        return when {
            bias == Bias.NONE -> "Bias is NONE: no side picked. Stand aside."
            bias == Bias.BULL && side == Side.SHORT -> "Against your BULL bias: skip, not a flip."
            bias == Bias.BEAR && side == Side.LONG -> "Against your BEAR bias: skip, not a flip."
            else -> null
        }
    }
}
