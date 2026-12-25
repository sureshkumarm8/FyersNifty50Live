package com.nifty50ops.watch.engine.manual

import com.nifty50ops.watch.engine.Math
import com.nifty50ops.watch.engine.Bar
import com.nifty50ops.watch.engine.SetupEvent
import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.Stage
import com.nifty50ops.watch.engine.num
import com.nifty50ops.watch.engine.parseOiLadder
import com.nifty50ops.watch.engine.r1

/** Port of services/entryContext.ts — the five "is the market with you?" questions. */
internal object EntryContextPort {
    private const val L = 1e5

    data class LadderTick(val t: Long, val oiLadder: String?)
    private data class Flow(val putsBelow: Double, val callsAbove: Double, val minutes: Long)

    /** JS `${n >= 0 ? '+' : ''}${n}` for an already-rounded number. */
    private fun signedNum(n: Double) = "${if (n >= 0) "+" else ""}${num(n)}"

    private fun flowNear(ticks: List<LadderTick>, now: Long, spot: Double, windowMs: Long, band: Double): Flow? {
        val recent = ticks.filter { !it.oiLadder.isNullOrEmpty() && it.t <= now }
        val last = recent.lastOrNull() ?: return null
        val first = recent.lastOrNull { it.t <= now - windowMs } ?: return null
        if (first === last) return null
        val a = parseOiLadder(first.oiLadder).associateBy { it.strike }
        var putsBelow = 0.0
        var callsAbove = 0.0
        for (r in parseOiLadder(last.oiLadder)) {
            val p = a[r.strike] ?: continue
            if (r.strike <= spot && r.strike >= spot - band) putsBelow += (r.putOI - p.putOI) / L
            if (r.strike >= spot && r.strike <= spot + band) callsAbove += (r.callOI - p.callOI) / L
        }
        return Flow(r1(putsBelow), r1(callsAbove), Math.round((last.t - first.t) / 60_000.0))
    }

    fun entryContext(
        side: Side, now: Long, spot: Double?, dayOpen: Double?, fiveMinBars: List<Bar>, ladderTicks: List<LadderTick>,
        supportWall: Double?, events: List<SetupEvent>, adv: Double?, dec: Double?
    ): ContextResult {
        val long = side == Side.LONG
        val checks = ArrayList<ContextCheck>()

        // 1 · trend
        run {
            val q = if (long) "Am I buying with the day, not against it?" else "Am I selling with the day, not against it?"
            val closes = fiveMinBars.takeLast(3).map { it.c }
            if (spot == null || dayOpen == null) {
                checks += ContextCheck("trend", q, Lean.UNKNOWN, "No price yet.")
            } else if (closes.size < 3) {
                val vsOpen = r1(spot - dayOpen)
                val lean = if (Math.abs(vsOpen) < 50) Lean.NEUTRAL else if ((vsOpen > 0) == long) Lean.FOR else Lean.AGAINST
                checks += ContextCheck("trend", q, lean, "Early: spot ${if (vsOpen >= 0) "+" else ""}${Math.round(vsOpen)} vs the open (5-min trend from ~09:30).")
            } else {
                val falling = closes[2] < closes[1] && closes[1] < closes[0]
                val rising = closes[2] > closes[1] && closes[1] > closes[0]
                val vsOpen = r1(spot - dayOpen)
                val dayDown = falling || vsOpen <= -50
                val dayUp = rising || vsOpen >= 50
                val lean = if (dayDown == dayUp) Lean.NEUTRAL else if (if (long) dayUp else dayDown) Lean.FOR else Lean.AGAINST
                checks += ContextCheck("trend", q, lean,
                    "5-min closes ${closes.joinToString(" → ") { Math.round(it).toString() }} (${if (falling) "falling" else if (rising) "rising" else "mixed"}); spot ${if (vsOpen >= 0) "+" else ""}${Math.round(vsOpen)} vs the open.")
            }
        }

        // 2 · flow
        run {
            val q = "Are the writers on my side right now?"
            val f = if (spot == null) null else flowNear(ladderTicks, now, spot, 5 * 60_000L, 100.0)
            if (f == null) {
                checks += ContextCheck("flow", q, Lean.UNKNOWN, "Needs ~5 min of OI ladder.")
            } else {
                val mine = if (long) f.putsBelow else f.callsAbove
                val theirs = if (long) f.callsAbove else f.putsBelow
                val lean = if (Math.abs(mine - theirs) < 3) Lean.NEUTRAL else if (mine > theirs) Lean.FOR else Lean.AGAINST
                checks += ContextCheck("flow", q, lean, "Last ${f.minutes} min, within 100 pts: puts below ${signedNum(f.putsBelow)} L · calls above ${signedNum(f.callsAbove)} L.")
            }
        }

        // 3 · wall strength
        run {
            val q = "Is my wall the strongest ${if (long) "floor" else "ceiling"} nearby?"
            val last = ladderTicks.lastOrNull { !it.oiLadder.isNullOrEmpty() && it.t <= now }
            val rows = if (last != null) parseOiLadder(last.oiLadder) else emptyList()
            val mineRow = rows.firstOrNull { it.strike == supportWall }
            if (mineRow == null || supportWall == null) {
                checks += ContextCheck("wall", q, Lean.UNKNOWN, "No wall or no OI ladder.")
            } else {
                fun oi(r: com.nifty50ops.watch.engine.LadderRow) = (if (long) r.putOI else r.callOI) / L
                val peers = rows.filter { it.strike != supportWall && (if (long) it.strike < supportWall && it.strike >= supportWall - 100 else it.strike > supportWall && it.strike <= supportWall + 100) }
                var big: com.nifty50ops.watch.engine.LadderRow? = null
                for (r in peers) if (big == null || oi(r) > oi(big)) big = r
                val ratio = if (big != null && oi(big) > 0) oi(mineRow) / oi(big) else null
                val lean = if (ratio == null) Lean.NEUTRAL else if (ratio >= 1) Lean.FOR else if (ratio < 0.8) Lean.AGAINST else Lean.NEUTRAL
                val bigTxt = if (big != null) " vs ${num(big.strike)}: ${num(r1(oi(big)))} L${if (ratio != null && ratio < 1) " (price may be drawn to ${num(big.strike)})" else ""}" else ""
                checks += ContextCheck("wall", q, lean, "${num(supportWall)}: ${num(r1(oi(mineRow)))} L ${if (long) "puts" else "calls"}$bigTxt.")
            }
        }

        // 4 · fresh side
        run {
            val q = if (long) "Is this a fresh floor, not one in a falling series?" else "Is this a fresh ceiling, not one in a rising series?"
            val failed = events.filter { it.side == side && it.stage == Stage.FAILED && it.t >= now - 30 * 60_000L && it.t <= now }
            val walls = LinkedHashSet<Double>().apply { failed.forEach { add(it.wall) } }.toList()
            val noun = if (long) "floor" else "ceiling"
            checks += ContextCheck("fresh", q,
                if (walls.size >= 2) Lean.AGAINST else if (walls.size == 1) Lean.NEUTRAL else Lean.FOR,
                if (walls.isNotEmpty()) "${walls.size} $noun${if (walls.size > 1) "s" else ""} failed in the last 30 min (${walls.joinToString(", ") { num(it) }})." else "No $noun failed in the last 30 min.")
        }

        // 5 · breadth
        run {
            val q = "Are most Nifty stocks moving my way?"
            if (adv == null || dec == null || adv + dec == 0.0) {
                checks += ContextCheck("breadth", q, Lean.UNKNOWN, "No breadth data.")
            } else {
                val share = (if (long) adv else dec) / (adv + dec)
                checks += ContextCheck("breadth", q, if (share >= 0.6) Lean.FOR else if (share <= 0.35) Lean.AGAINST else Lean.NEUTRAL, "${num(adv)} up / ${num(dec)} down.")
            }
        }

        val against = checks.count { it.lean == Lean.AGAINST }
        val forCount = checks.count { it.lean == Lean.FOR }
        val summary = when {
            against >= 3 -> "$against of 5 point the other way. This is a counter-move trade: wait for a second test, or skip."
            against == 2 -> "2 of 5 point the other way. Take it only if the trigger is clean, and keep the stop exactly where it is."
            forCount >= 3 -> "$forCount of 5 are with you."
            else -> "Mixed. Your trigger and stop decide."
        }
        return ContextResult(checks, against, forCount, summary)
    }
}
