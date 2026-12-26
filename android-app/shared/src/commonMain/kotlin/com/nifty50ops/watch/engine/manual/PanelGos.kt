package com.nifty50ops.watch.engine.manual

import com.nifty50ops.watch.engine.DayDecision
import com.nifty50ops.watch.engine.DayState
import com.nifty50ops.watch.engine.FirstGo
import com.nifty50ops.watch.engine.Plan
import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.fmtIn
import com.nifty50ops.watch.engine.istMinutes
import com.nifty50ops.watch.engine.Stage
import com.nifty50ops.watch.engine.Tone
import com.nifty50ops.watch.engine.istClock
import com.nifty50ops.watch.engine.makeFirstGo

/**
 * Every GO the Manual panel gives today, not only the first. A missed or void first GO no longer
 * ends the day: a later panel GO, still inside its 3-minute window, becomes the decision.
 * Pure: the clock and the re-decide step are passed in.
 */
object PanelGos {
    /** Each confirmation the panel said GO to (wall-map ● dots), oldest first. */
    fun list(rows: List<WallHistoryRow>): List<FirstGo> = rows.flatMap { row ->
        row.events.mapNotNull { e ->
            val plan = e.plan ?: return@mapNotNull null
            if (e.stage != Stage.CONFIRMED || row.verdicts?.get(e.side)?.allowed != true) null else makeFirstGo(plan, e.t)
        }
    }.distinctBy { it.barAt to it.side }

    private fun matches(t: Long, side: Side, g: FirstGo) =
        side == g.side && t >= g.barAt && t <= g.validUntil + 2 * 60_000L

    /**
     * [base] is the first-GO decision; [redecide] runs the same rules with another GO in its place.
     * [skipped] = panel GOs the trader skipped (they don't come back).
     */
    fun apply(now: Long, base: DayDecision, gos: List<FirstGo>, skipped: Set<Long>, redecide: (FirstGo) -> DayDecision): DayDecision {
        val t = base.ticket
        if (t != null) {
            // a trade taken on a later panel GO is on plan for that GO
            if (base.go?.let { matches(t.loggedAt, t.side, it) } == true) return base
            return gos.lastOrNull { matches(t.loggedAt, t.side, it) }?.let(redecide) ?: base
        }
        if (base.state != DayState.MISSED && base.state != DayState.WAITING && base.state != DayState.NO_TRADE) return base
        val fresh = gos.lastOrNull { now >= it.confirmedAt && now <= it.validUntil && it.barAt != base.go?.barAt && it.barAt !in skipped }
        if (fresh != null) {
            val d = redecide(fresh)
            if (d.state == DayState.GO) return d
        }
        if (base.state != DayState.MISSED) return base
        val g = base.go
        val open = istMinutes(now) <= Plan.GO_UNTIL_MIN + Plan.GO_VALID_MS / 60_000L
        return base.copy(
            state = if (open) DayState.WAITING else DayState.NO_TRADE,
            tone = if (open) Tone.WAIT else Tone.DONE,
            title = if (open) "First GO missed · watch for the next" else "No more GOs today",
            lines = listOfNotNull(
                g?.let { "First GO was ${it.side} off ${fmtIn(it.wall)} at ${istClock(it.confirmedAt)}: don't chase it." },
                if (open) "Every later panel GO shows here with its levels and a 3-minute window." else "Signals counted until 14:45.",
                if (open) "No GO on screen = nothing to do." else null
            ),
            msLeft = null
        )
    }
}
