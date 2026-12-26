package com.nifty50ops.watch.engine

/**
 * WALL SETUP — Kotlin port of services/wallSetup.ts (the trader's manual read as a state
 * machine). Kept line-for-line with the TypeScript so the golden test
 * (app/src/test, data from scripts/exportAndroidGolden.ts) can demand identical events.
 *
 *   IDLE -> AT_WALL -> STALLING -> TURNING -> CONFIRMED
 *                \-------------------------> FAILED (close beyond wall -/+ failBuffer)
 *
 * Pure: no Android, no I/O, no clock. Never places an order.
 */

enum class Side { LONG, SHORT }
enum class Stage { IDLE, AT_WALL, STALLING, TURNING, CONFIRMED, FAILED }

/** JavaScript Math.round(n * 10) / 10 (ties toward +infinity, like Java's Math.round). */
fun r1(n: Double): Double = Math.round(n * 10).toDouble() / 10.0

class Bar(val t: Long, var o: Double, var h: Double, var l: Double, var c: Double, var n: Int) {
    fun copy(t: Long = this.t) = Bar(t, o, h, l, c, n)
}

data class WallsAt(
    val floor: Double?,
    val floorOIChangePct: Double?,
    val ceiling: Double?,
    val ceilingOIChangePct: Double?
)

data class SetupParams(
    val nearPts: Double = 25.0,
    val failBuffer: Double = 5.0,
    val stallTolerance: Double = 2.0,
    val targetPts: Double = 30.0,
    val maxRiskPts: Double = 30.0,
    val leaveBuffer: Double = 15.0,
    val minBounce: Double = 10.0
)

data class SetupPlan(
    val side: Side,
    val wall: Double,
    val entry: Double,
    val stop: Double,
    val target: Double,
    val targetCapped: Boolean,
    val stopCapped: Boolean,
    val room: Double?,
    val risk: Double,
    val reward: Double,
    val wallDefended: Boolean?,
    val roomOk: Boolean
)

data class SetupEvent(
    val t: Long,
    val side: Side,
    val stage: Stage,
    val spot: Double,
    val wall: Double,
    val note: String,
    val plan: SetupPlan? = null
)

class Tracker {
    var stage = Stage.IDLE
    var wall: Double? = null
    var extreme: Double? = null
    var breakLevel: Double? = null
    var barsSinceExtreme = 0
    var turned = false
    fun reset() { stage = Stage.IDLE; wall = null; extreme = null; breakLevel = null; barsSinceExtreme = 0; turned = false }
}

class SetupState {
    val long = Tracker()
    val short = Tracker()
    val bars = ArrayList<Bar>()
}

data class Tick(
    val t: Long,
    val spot: Double,
    val oiLadder: String?,
    val open: Double? = null,
    val adv: Double? = null,
    val dec: Double? = null
)

/** Group ticks into 1-minute bars (IST minute boundaries equal UTC ones). */
fun toMinuteBars(ticks: List<Tick>): List<Bar> {
    val bars = ArrayList<Bar>()
    for (tk in ticks) {
        val spot = tk.spot
        if (!spot.isFinite() || spot <= 0) continue
        val start = Math.floorDiv(tk.t, 60_000L) * 60_000L
        val last = bars.lastOrNull()
        if (last != null && last.t == start) {
            last.h = maxOf(last.h, spot); last.l = minOf(last.l, spot); last.c = spot; last.n++
        } else bars.add(Bar(start, spot, spot, spot, spot, 1))
    }
    return bars
}

/** Group 1-minute bars into 5-minute bars. */
fun toFiveMinuteBars(bars: List<Bar>): List<Bar> {
    val out = ArrayList<Bar>()
    for (b in bars) {
        val start = Math.floorDiv(b.t, 300_000L) * 300_000L
        val last = out.lastOrNull()
        if (last != null && last.t == start) {
            last.h = maxOf(last.h, b.h); last.l = minOf(last.l, b.l); last.c = b.c; last.n += b.n
        } else out.add(b.copy(t = start))
    }
    return out
}

/** The plan a confirmation at `entry` would get. */
fun plan(side: Side, wall: Double, entry: Double, walls: WallsAt, p: SetupParams, oiChange: Double?): SetupPlan {
    val sign = if (side == Side.LONG) 1 else -1
    val nextWall = if (side == Side.LONG) walls.ceiling else walls.floor
    val room = if (nextWall == null) null else Math.round(Math.abs(nextWall - entry) * 10).toDouble() / 10.0
    var target = entry + sign * p.targetPts
    var targetCapped = false
    val ahead = nextWall != null && sign * (nextWall - entry) > 0
    if (ahead && room != null && room - 5 < p.targetPts && room - 5 >= 5) {
        target = nextWall!! - sign * 5
        targetCapped = true
    }
    val wallStop = wall - sign * p.failBuffer
    val stopCapped = sign * (entry - wallStop) > p.maxRiskPts
    val stop = if (stopCapped) entry - sign * p.maxRiskPts else wallStop
    return SetupPlan(
        side = side, wall = wall,
        entry = r1(entry), stop = r1(stop), target = r1(target),
        targetCapped = targetCapped, stopCapped = stopCapped, room = room,
        risk = r1(Math.abs(entry - stop)), reward = r1(Math.abs(target - entry)),
        wallDefended = oiChange?.let { it > 0 },
        roomOk = if (!ahead) nextWall == null else room!! >= p.targetPts
    )
}

private fun stepSide(tr: Tracker, side: Side, bar: Bar, walls: WallsAt, p: SetupParams): List<SetupEvent> {
    val events = ArrayList<SetupEvent>()
    val isLong = side == Side.LONG
    val sign = if (isLong) 1 else -1
    val liveWall = if (isLong) walls.floor else walls.ceiling
    val oiChange = if (isLong) walls.floorOIChangePct else walls.ceilingOIChangePct
    fun emit(stage: Stage, note: String, plan: SetupPlan? = null) {
        tr.stage = stage
        events.add(SetupEvent(bar.t, side, stage, bar.c, tr.wall!!, note, plan))
    }

    if (tr.stage == Stage.CONFIRMED || tr.stage == Stage.FAILED) tr.reset()

    if (tr.stage == Stage.IDLE) {
        if (liveWall == null) return events
        val dist = sign * (bar.c - liveWall)
        if (dist >= -p.failBuffer && dist <= p.nearPts) {
            tr.wall = liveWall
            tr.extreme = if (isLong) bar.l else bar.h
            tr.breakLevel = if (isLong) bar.h else bar.l
            tr.barsSinceExtreme = 0
            tr.turned = false
            val defended = if (oiChange == null) "" else " · writers ${if (oiChange > 0) "+" else ""}${num(oiChange)}%"
            emit(Stage.AT_WALL, "${if (isLong) "Floor" else "Ceiling"} ${num(liveWall)}: ${Math.round(Math.abs(bar.c - liveWall))} pts away$defended")
        }
        return events
    }

    val wall = tr.wall!!
    if (sign * (bar.c - wall) < -p.failBuffer) {
        emit(Stage.FAILED, "Closed ${Math.round(Math.abs(bar.c - wall))} pts ${if (isLong) "below" else "above"} ${num(wall)}: wall failed")
        return events
    }
    if (sign * (bar.c - wall) > p.nearPts + p.leaveBuffer && !tr.turned) {
        tr.reset()
        return events
    }

    val newExtreme = if (isLong) bar.l < tr.extreme!! - p.stallTolerance else bar.h > tr.extreme!! + p.stallTolerance
    if (newExtreme) {
        tr.extreme = if (isLong) bar.l else bar.h
        tr.breakLevel = if (isLong) bar.h else bar.l
        tr.barsSinceExtreme = 0
        tr.turned = false
        if (tr.stage != Stage.AT_WALL) tr.stage = Stage.AT_WALL
        return events
    }

    tr.barsSinceExtreme++
    if (if (isLong) bar.l < tr.extreme!! else bar.h > tr.extreme!!) tr.extreme = if (isLong) bar.l else bar.h

    if (tr.stage == Stage.AT_WALL && tr.barsSinceExtreme >= 1) {
        emit(Stage.STALLING, "No new ${if (isLong) "low" else "high"} past ${Math.round(tr.extreme!!)} for ${tr.barsSinceExtreme} min")
    }

    val turning = if (isLong) bar.l > tr.extreme!! && bar.c > tr.extreme!! else bar.h < tr.extreme!! && bar.c < tr.extreme!!
    if (!tr.turned && turning && tr.barsSinceExtreme >= 1) {
        tr.turned = true
        emit(Stage.TURNING, "${if (isLong) "Higher low" else "Lower high"} above ${Math.round(tr.extreme!!)}; break level ${Math.round(tr.breakLevel!!)}")
    }

    if (tr.turned && sign * (bar.c - tr.breakLevel!!) > 0 && sign * (bar.c - tr.extreme!!) >= p.minBounce) {
        val pl = plan(side, wall, bar.c, walls, p, oiChange)
        emit(Stage.CONFIRMED, "Closed ${Math.round(bar.c)} through ${Math.round(tr.breakLevel!!)}", pl)
    }
    return events
}

/** Advance both trackers by one completed 1-minute bar. */
fun stepWallSetup(state: SetupState, bar: Bar, walls: WallsAt, params: SetupParams = SetupParams()): List<SetupEvent> {
    state.bars.add(bar)
    if (state.bars.size > 400) state.bars.subList(0, state.bars.size - 400).clear()
    return stepSide(state.long, Side.LONG, bar, walls, params) + stepSide(state.short, Side.SHORT, bar, walls, params)
}

/** Trail once the target is made: last 1-min low - 5 (LONG) / high + 5 (SHORT), never loosened. */
fun trailLevel(side: Side, bars: List<Bar>, previous: Double?, buffer: Double = 5.0): Double? {
    val last = bars.lastOrNull() ?: return previous
    val level = if (side == Side.LONG) last.l - buffer else last.h + buffer
    if (previous == null) return r1(level)
    return r1(if (side == Side.LONG) maxOf(previous, level) else minOf(previous, level))
}

/** JavaScript-style number text: 25700 not 25700.0. */
fun num(d: Double): String = if (d == Math.floor(d) && Math.abs(d) < 1e15) d.toLong().toString() else d.toString()
