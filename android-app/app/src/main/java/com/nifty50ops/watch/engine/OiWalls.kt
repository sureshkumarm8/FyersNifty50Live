package com.nifty50ops.watch.engine

/**
 * OI WALLS — Kotlin port of parseOiLadder / wallRoom / wallContext (services/oiWalls.ts)
 * and the co-pilot's wallsAt (ops/copilot.mjs). Pure.
 */

data class LadderRow(val strike: Double, val putOI: Double, val callOI: Double)

private val LADDER_PART = Regex("""^(\d+(?:\.\d+)?):([\d.]+)/([\d.]+)$""")

/** "25200:68.0/39.0;..." -> rows with OI back in contracts (lakh * 1e5). */
fun parseOiLadder(ladder: String?): List<LadderRow> {
    if (ladder.isNullOrEmpty()) return emptyList()
    return ladder.split(';').mapNotNull { part ->
        val m = LADDER_PART.matchEntire(part.trim()) ?: return@mapNotNull null
        LadderRow(
            m.groupValues[1].toDouble(),
            (m.groupValues[2].toDoubleOrNull() ?: Double.NaN) * 1e5,
            (m.groupValues[3].toDoubleOrNull() ?: Double.NaN) * 1e5
        )
    }
}

data class WallRoom(val wallStrike: Double?, val wallOI: Double, val room: Double?)

/** Nearest strike in the trade's path whose OI is at least minShare of the largest on that side. */
fun wallRoom(ladder: String?, spot: Double, direction: Side, minShare: Double = 0.5): WallRoom {
    val rows = parseOiLadder(ladder)
    val side = if (direction == Side.SHORT) rows.filter { it.strike <= spot }.map { it.strike to it.putOI }
               else rows.filter { it.strike >= spot }.map { it.strike to it.callOI }
    // JS Math.max(0, ...xs): NaN anywhere makes it NaN, and NaN <= 0 is false
    var largest = 0.0
    for ((_, oi) in side) { if (oi.isNaN() || largest.isNaN()) largest = Double.NaN else if (oi > largest) largest = oi }
    if (largest <= 0) return WallRoom(null, 0.0, null)
    val wall = side.filter { it.second >= largest * minShare }
        .sortedBy { Math.abs(it.first - spot) } // stable, like Array.prototype.sort
        .firstOrNull() ?: return WallRoom(null, 0.0, null)
    return WallRoom(wall.first, wall.second, Math.round(Math.abs(spot - wall.first) * 100).toDouble() / 100.0)
}

data class LadderSnap(val timestamp: Long, val oiLadder: String?)

data class WallContext(
    val floor: Double?, val floorRoom: Double?, val floorOIChangePct: Double?,
    val ceiling: Double?, val ceilingRoom: Double?, val ceilingOIChangePct: Double?,
    val comparedMinutes: Long?
)

/** Both walls around spot and whether their writers are adding or leaving. `history` newest-first. */
fun wallContext(history: List<LadderSnap>, spot: Double, lookbackMinutes: Int = 5): WallContext {
    val laddered = history.filter { !it.oiLadder.isNullOrEmpty() }
    val latest = laddered.firstOrNull()
    val floor = wallRoom(latest?.oiLadder, spot, Side.SHORT)
    val ceiling = wallRoom(latest?.oiLadder, spot, Side.LONG)
    val earlier = latest?.let { l -> laddered.firstOrNull { it.timestamp <= l.timestamp - lookbackMinutes * 60_000L } }

    fun change(strike: Double?, put: Boolean): Double? {
        if (earlier == null || strike == null) return null
        fun pick(ladder: String?) = parseOiLadder(ladder).firstOrNull { it.strike == strike }?.let { if (put) it.putOI else it.callOI }
        val now = pick(latest!!.oiLadder)
        val then = pick(earlier.oiLadder)
        // JS: now === undefined || !then  (then undefined, 0 or NaN)
        if (now == null || then == null || then == 0.0 || then.isNaN()) return null
        return Math.round(((now - then) / then) * 1000).toDouble() / 10.0
    }

    return WallContext(
        floor.wallStrike, floor.room, change(floor.wallStrike, true),
        ceiling.wallStrike, ceiling.room, change(ceiling.wallStrike, false),
        if (earlier != null) Math.round((latest!!.timestamp - earlier.timestamp) / 60_000.0) else null
    )
}

/** ops/copilot.mjs wallsAt: walls in force at time t from the day's ticks (oldest-first). */
fun wallsAt(ticks: List<Tick>, t: Long, spot: Double): WallsAt? {
    val hist = ArrayList<LadderSnap>()
    var i = ticks.size - 1
    while (i >= 0 && hist.size < 20) {
        val tk = ticks[i]
        if (tk.t <= t && !tk.oiLadder.isNullOrEmpty()) hist.add(LadderSnap(tk.t, tk.oiLadder))
        i--
    }
    if (hist.isEmpty() || t - hist[0].timestamp > 5 * 60_000L) return null
    val w = wallContext(hist, spot, 5)
    return WallsAt(w.floor, w.floorOIChangePct, w.ceiling, w.ceilingOIChangePct)
}
