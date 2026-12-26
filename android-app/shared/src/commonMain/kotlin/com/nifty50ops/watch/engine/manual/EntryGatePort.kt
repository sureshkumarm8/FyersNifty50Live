package com.nifty50ops.watch.engine.manual

import com.nifty50ops.watch.engine.Math
import com.nifty50ops.watch.engine.LadderRow
import com.nifty50ops.watch.engine.SetupEvent
import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.Stage
import com.nifty50ops.watch.engine.istClock
import com.nifty50ops.watch.engine.num
import com.nifty50ops.watch.engine.parseOiLadder
import com.nifty50ops.watch.engine.r1

/** Port of services/entryGate.ts — leanWall, entryGate, quickPlan. */
internal object EntryGatePort {
    private const val L = 1e5

    fun leanWall(side: Side, entry: Double?, stop: Double?): Double? {
        if (entry == null || stop == null) return null
        val sign = if (side == Side.LONG) 1 else -1
        if (sign * (entry - stop) <= 0) return null
        val s = if (side == Side.LONG) Math.floor(entry / 50) * 50 else Math.ceil(entry / 50) * 50
        return if (sign * (s - stop) > 0) s else null
    }

    fun entryGate(side: Side, now: Long, entry: Double?, stop: Double?, target: Double?, context: ContextResult,
                  ladderNow: String?, ladderAgo: String?, events: List<SetupEvent>): GateResult {
        val items = ArrayList<GateItem>()
        val sign = if (side == Side.LONG) 1 else -1
        if (context.against >= 3) items += GateItem("counter", "REASON", "${context.against} of 5 checks are against a ${side.name}. Counter-move trade: your three losses in a row were this kind.")
        val wall = context.checks.firstOrNull { it.id == "wall" }
        if (wall?.lean == Lean.AGAINST) items += GateItem("weakWall", "REASON", "Weak wall. ${wall.detail} Price tends to be pulled to the bigger wall${if (stop != null) ", and your ${num(stop)} stop sits before it" else ""}.")
        val recent = events.filter { it.stage == Stage.CONFIRMED && it.t <= now && it.t >= now - 15 * 60_000L }
        val last = recent.lastOrNull()
        if (last != null && last.side != side) {
            items += GateItem("liveSetup", "REASON", "The app's live setup is ${last.side.name} off ${num(last.wall)} (confirmed ${istClock(last.t)}, ${Math.round((now - last.t) / 60_000.0)} min ago). You are going the other way.")
        }
        if (entry != null && target != null && !ladderNow.isNullOrEmpty() && sign * (target - entry) > 0) {
            val nowRows = parseOiLadder(ladderNow)
            val ago = parseOiLadder(ladderAgo).associateBy { it.strike }
            fun oi(r: LadderRow) = (if (side == Side.LONG) r.callOI else r.putOI) / L
            val inPath = nowRows.filter { sign * (it.strike - entry) > 0 && sign * (it.strike - target) <= 20 }
            var big: LadderRow? = null
            for (r in inPath) if (big == null || oi(r) > oi(big)) big = r
            val before = big?.let { ago[it.strike] }
            val short = big?.let { sign * (it.strike - target) }
            if (big != null && before != null && short != null && short >= 0 && short <= 20 && oi(big) > oi(before)) {
                val tp = r1(big.strike - sign * 20)
                items += GateItem("targetWall", "WARN",
                    "Target ${num(target)} is ${num(r1(short))} pts short of the ${num(big.strike)} ${if (side == Side.LONG) "ceiling" else "floor"}, and its writers are adding (${num(r1(oi(before)))} → ${num(r1(oi(big)))} L). Price often stalls before a growing wall: take profit near ${num(tp)}, or trail.")
            }
        }
        return GateResult(items, items.any { it.severity == "REASON" })
    }

    fun quickPlan(side: Side, spot: Double?, bars: List<Pair<Double, Double>>, nextWall: Double?): QuickPlan? {
        if (spot == null || bars.isEmpty()) return null
        val sign = if (side == Side.LONG) 1 else -1
        val last3 = bars.takeLast(3)
        val stop = r1(if (side == Side.LONG) last3.minOf { it.second } - 5 else last3.maxOf { it.first } + 5)
        if (sign * (spot - stop) <= 0) return null
        val beforeWall = if (nextWall != null && sign * (nextWall - spot) > 10) r1(nextWall - sign * 10) else null
        val target = beforeWall ?: r1(spot + sign * 30)
        return QuickPlan(spot, stop, target, "stop ${if (sign > 0) "under" else "over"} the last 3 one-min bars, target ${if (beforeWall != null) "10 before the ${num(nextWall!!)} wall" else "+30 pts"}")
    }
}
