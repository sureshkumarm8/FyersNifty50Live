package com.nifty50ops.watch.engine.manual

import com.nifty50ops.watch.engine.DayDecision
import com.nifty50ops.watch.engine.DayState
import com.nifty50ops.watch.engine.FirstGo
import com.nifty50ops.watch.engine.Stage
import com.nifty50ops.watch.engine.istClock
import com.nifty50ops.watch.engine.makeFirstGo

/**
 * Every GO the Manual panel gives today, for the record. Only the FIRST GO is the plan's trade
 * (the measured edge, 15/20 +261, is first-GO only): later panel GOs never become the decision,
 * never get "I entered", and a trade on one is OFF PLAN. Pure.
 */
object PanelGos {
    /** Each confirmation the panel said GO to (wall-map ● dots), oldest first. */
    fun list(rows: List<WallHistoryRow>): List<FirstGo> = rows.flatMap { row ->
        row.events.mapNotNull { e ->
            val plan = e.plan ?: return@mapNotNull null
            if (e.stage != Stage.CONFIRMED || row.verdicts?.get(e.side)?.allowed != true) null else makeFirstGo(plan, e.t)
        }
    }.distinctBy { it.barAt to it.side }

    /** The label of one panel GO row, given the day's decision (first GO's state, ticket, skip). */
    fun status(g: FirstGo, first: FirstGo?, d: DayDecision?, skippedBarAt: Long?, now: Long): String {
        if (first == null || g.barAt != first.barAt) return "not the plan · record only"
        val t = d?.ticket
        return when {
            d?.state == DayState.GO && t == null && skippedBarAt != g.barAt -> "LIVE · act by ${istClock(g.validUntil, true)} · first GO"
            t != null && d.onPlan == true -> "entered · first GO"
            skippedBarAt == g.barAt -> "skipped · first GO"
            d?.state == DayState.MISSED && now <= g.validUntil -> "void · past the chase limit · first GO"
            else -> "window closed ${istClock(g.validUntil)} · first GO"
        }
    }
}
