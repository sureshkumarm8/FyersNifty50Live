package com.nifty50ops.watch.engine.manual

import com.nifty50ops.watch.engine.Math
import com.nifty50ops.watch.engine.Plan
import com.nifty50ops.watch.engine.SetupEvent
import com.nifty50ops.watch.engine.SetupParams
import com.nifty50ops.watch.engine.SetupPlan
import com.nifty50ops.watch.engine.SetupState
import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.Stage
import com.nifty50ops.watch.engine.WallsAt
import com.nifty50ops.watch.engine.fmtIn
import com.nifty50ops.watch.engine.inGoWindow
import com.nifty50ops.watch.engine.istClock
import com.nifty50ops.watch.engine.istMinutes
import com.nifty50ops.watch.engine.num
import com.nifty50ops.watch.engine.parseOiLadder
import com.nifty50ops.watch.engine.plan
import com.nifty50ops.watch.engine.r1

/** Port of services/wallDecision.ts — one side's panel: stage, trigger, plan, checks, verdict. */
internal object WallDecisionPort {
    data class Day(val open: Double?, val adv: Double?, val dec: Double?, val fiveMinCloses: List<Double>)

    private const val RECENT_FAIL_MS = 15 * 60_000L
    private val CONTEXT_LABEL = mapOf("trend" to "With the day", "flow" to "Writers with me", "wall" to "Strongest wall", "fresh" to "Fresh side", "breadth" to "Breadth")
    private fun leanOk(l: Lean?): Boolean? = if (l == Lean.FOR) true else if (l == Lean.AGAINST) false else null

    fun dayAlignment(side: Side, now: Long, spot: Double?, day: Day?): List<DecisionCheck> {
        val sign = if (side == Side.LONG) 1 else -1
        val open = day?.open
        val vsOpen = if (spot == null || open == null) null else r1(sign * (spot - open))
        val breadth = if (day != null && day.adv != null && day.dec != null && day.adv.isFinite() && day.dec.isFinite()) sign * (day.adv - day.dec) else null
        val c = day?.fiveMinCloses?.takeLast(3) ?: emptyList()
        val step = if (c.size < 3) 0 else if (c[2] > c[1] && c[1] > c[0]) 1 else if (c[2] < c[1] && c[1] < c[0]) -1 else 0
        val trend = step * sign
        val pm = istMinutes(now) >= Plan.PM_TREND_FROM_MIN
        val trendOk: Boolean? = if (c.size < 3) null else if (pm) trend > 0 else trend >= 0
        val long = side == Side.LONG
        return listOf(
            DecisionCheck("open", "With the open", vsOpen?.let { it > 0 },
                if (vsOpen == null) "No open price yet." else "${Math.abs(Math.round(vsOpen))} pts ${if (vsOpen > 0) (if (long) "above" else "below") else (if (long) "below" else "above")} the open (${Math.round(open!!)})"),
            DecisionCheck("breadth", "Breadth not against", breadth?.let { it >= -5 },
                if (breadth == null) "No breadth yet." else "${num(day!!.adv!!)} up / ${num(day.dec!!)} down"),
            DecisionCheck("trend", if (pm) "5-min trend with you" else "5-min trend not against", trendOk,
                (if (c.size < 3) "Fewer than three 5-min bars yet." else "5-min closes ${c.joinToString(" → ") { Math.round(it).toString() }}") +
                    (if (pm) " · after 11:30 the closes must step with the trade" else ""))
        )
    }

    fun triggerPrice(side: Side, extreme: Double?, breakLevel: Double?, p: SetupParams): Double? {
        if (extreme == null || breakLevel == null) return null
        return if (side == Side.LONG) maxOf(breakLevel, extreme + p.minBounce) else minOf(breakLevel, extreme - p.minBounce)
    }

    fun sideDecision(
        side: Side, now: Long, spot: Double?, state: SetupState, events: List<SetupEvent>, walls: WallsAt?,
        ladderNow: String?, context: ContextResult?, day: Day?, p: SetupParams = SetupParams()
    ): SideDecision {
        val long = side == Side.LONG
        val sign = if (long) 1 else -1
        val tr = if (long) state.long else state.short
        val stage = if (tr.stage == Stage.CONFIRMED || tr.stage == Stage.FAILED) Stage.IDLE else tr.stage
        val mine = events.filter { it.side == side }
        val lastConfirm = mine.lastOrNull { it.stage == Stage.CONFIRMED }
        val lastFail = mine.lastOrNull { it.stage == Stage.FAILED }
        fun doneAt(e: SetupEvent) = e.t + 60_000L

        val liveWall = if (long) walls?.floor else walls?.ceiling
        val wall = if (stage != Stage.IDLE && tr.wall != null) tr.wall else liveWall
        val wallOIChangePct = if (long) walls?.floorOIChangePct else walls?.ceilingOIChangePct
        val ladderRow = if (wall == null) null else parseOiLadder(ladderNow).firstOrNull { it.strike == wall }
        val wallOILakh = ladderRow?.let { r1((if (long) it.putOI else it.callOI) / 1e5) }
        val distToWall = if (spot == null || wall == null) null else r1(sign * (spot - wall))

        val freshConfirm = if (lastConfirm != null && now - doneAt(lastConfirm) <= Plan.GO_VALID_MS && !(lastFail != null && lastFail.t > lastConfirm.t)) lastConfirm else null
        val trigger = if (stage == Stage.TURNING) triggerPrice(side, tr.extreme, tr.breakLevel, p) else null
        val distToTrigger = if (trigger == null || spot == null) null else r1(sign * (trigger - spot))

        var thePlan: SetupPlan? = freshConfirm?.plan
        if (thePlan == null && trigger != null && wall != null && walls != null) thePlan = plan(side, wall, trigger, walls, p, wallOIChangePct)

        // --- checks
        val checks = ArrayList<DecisionCheck>()
        checks += DecisionCheck("defended", "Wall defended", wallOIChangePct?.let { it > 0 },
            if (wallOIChangePct == null) "No OI change yet."
            else "${if (long) "Put" else "Call"} writers at ${wall?.let { num(it) } ?: "null"} ${if (wallOIChangePct > 0) "adding" else "pulling out"} ${if (wallOIChangePct > 0) "+" else ""}${num(wallOIChangePct)}% in ~5 min${if (wallOILakh != null) " (${num(wallOILakh)} L)" else ""}")
        run {
            val nextWall = if (long) walls?.ceiling else walls?.floor
            val from = thePlan?.entry ?: spot
            val room = thePlan?.room ?: (if (nextWall != null && from != null) r1(Math.abs(nextWall - from)) else null)
            val ahead = nextWall != null && from != null && sign * (nextWall - from) > 0
            checks += DecisionCheck("room", "Room ≥ ${num(p.targetPts)}",
                if (room == null) null else if (!ahead) true else room >= p.targetPts,
                if (room == null) "Next wall unknown." else if (!ahead) "No ${if (long) "ceiling" else "floor"} in the way." else "${num(room)} pts to the ${if (long) "ceiling" else "floor"} at ${num(nextWall!!)}")
        }
        for (c in context?.checks ?: emptyList()) {
            if (c.id == "trend" || c.id == "breadth") continue
            checks += DecisionCheck(c.id, CONTEXT_LABEL[c.id] ?: c.id, leanOk(c.lean), c.detail)
        }
        val align = dayAlignment(side, now, spot, day)
        checks.addAll(0, align)
        val pmNow = istMinutes(now) >= Plan.PM_TREND_FROM_MIN
        fun mustBeTrue(c: DecisionCheck) = c.id == "open" || (pmNow && c.id == "trend")
        val dayAligned = align.all { if (mustBeTrue(it)) it.ok == true else it.ok != false }
        val forCount = checks.count { it.ok == true }
        val againstCount = checks.count { it.ok == false }

        val blockers = ArrayList<String>()
        val warnings = ArrayList<String>()
        val room = checks.firstOrNull { it.id == "room" }
        if (room?.ok == false) warnings += "room under ${num(p.targetPts)}${if (room.detail.isNotEmpty()) " (${room.detail})" else ""}"
        if (wallOIChangePct != null && wallOIChangePct < 0) blockers += "writers pulling out"
        val ctxAgainst = context?.against ?: 0
        if (ctxAgainst >= 3) blockers += "$ctxAgainst of 5 market checks against"
        if (!dayAligned) blockers += "not with the day (${align.filter { it.ok == false || (mustBeTrue(it) && it.ok != true) }.joinToString(", ") { it.label.lowercase() }})"
        val windowBar = if (freshConfirm != null) freshConfirm.t else if (stage == Stage.TURNING) Math.floorDiv(now, 60_000L) * 60_000L else null
        if (windowBar != null && !inGoWindow(windowBar)) blockers += "outside 09:20–14:45 (the tested window)"
        if (lastFail != null && now - doneAt(lastFail) <= RECENT_FAIL_MS) warnings += "this side's wall failed at ${istClock(lastFail.t)}"

        // --- verdict
        val wallName = if (long) "floor" else "ceiling"
        val wallNameCap = wallName.replaceFirstChar { it.uppercase() }
        val recentFail = lastFail != null && now - doneAt(lastFail) <= RECENT_FAIL_MS && !(lastConfirm != null && lastConfirm.t > lastFail.t)
        val verdict: Verdict
        val headline: String
        val sub: String
        if (freshConfirm != null) {
            val ago = maxOf(0L, Math.round((now - doneAt(freshConfirm)) / 60_000.0))
            verdict = if (blockers.isNotEmpty()) Verdict.AVOID else Verdict.GO
            headline = "${side.name} confirmed off ${num(freshConfirm.wall)}"
            val when_ = if (ago != 0L) "$ago min ago" else "this minute"
            sub = if (blockers.isNotEmpty()) "Confirmed $when_, but ${blockers.joinToString(" · ")}." else "Confirmed $when_ at ${fmtIn(freshConfirm.spot)}. Plan below."
        } else if (stage == Stage.TURNING && trigger != null) {
            verdict = if (blockers.isNotEmpty()) Verdict.AVOID else Verdict.READY
            headline = "1-min close ${if (long) "above" else "below"} ${fmtIn(trigger)} confirms"
            sub = if (blockers.isNotEmpty()) "Turning at ${tr.wall?.let { num(it) } ?: "null"}, but ${blockers.joinToString(" · ")}."
                  else "${if (long) "Higher low" else "Lower high"} at ${tr.wall?.let { num(it) } ?: "null"}${if (distToTrigger != null) " · ${Math.round(Math.abs(distToTrigger))} pts ${if (distToTrigger > 0) "to go" else "through (wait for the close)"}" else ""}."
        } else if (recentFail && stage == Stage.IDLE) {
            verdict = Verdict.NONE
            headline = "$wallNameCap ${num(lastFail!!.wall)} failed at ${istClock(lastFail.t)}"
            sub = if (wall != null && wall != lastFail.wall) "Next $wallName ${num(wall)} · a setup starts within ${num(p.nearPts)} pts." else "Wait for price to test a $wallName again."
        } else if (stage == Stage.AT_WALL || stage == Stage.STALLING) {
            verdict = Verdict.WATCH
            headline = "At the $wallName ${tr.wall?.let { num(it) } ?: "null"}"
            sub = if (stage == Stage.STALLING) "No new ${if (long) "low" else "high"} past ${fmtIn(tr.extreme)} · wait for a ${if (long) "higher low" else "lower high"}."
                  else "Testing ${tr.wall?.let { num(it) } ?: "null"} · wait for it to stall, then turn."
        } else {
            verdict = Verdict.NONE
            headline = if (wall == null) "No $wallName in the ladder" else "$wallNameCap ${num(wall)}"
            sub = if (distToWall == null) "Waiting for data." else if (distToWall < 0)
                "Price is ${Math.round(Math.abs(distToWall))} pts ${if (long) "below" else "above"} it."
                else "${Math.round(distToWall)} pts ${if (long) "above" else "below"} · a setup starts within ${num(p.nearPts)} pts."
        }

        val keepPlan = verdict == Verdict.GO || verdict == Verdict.READY || (verdict == Verdict.AVOID && (freshConfirm != null || trigger != null))
        return SideDecision(
            side, verdict, headline, sub, stage, wall, distToWall, wallOILakh, wallOIChangePct,
            trigger, distToTrigger, if (keepPlan) thePlan else null,
            freshConfirm?.let { doneAt(it) }, checks, forCount, againstCount, blockers, warnings,
            freshConfirm?.let { doneAt(it) + Plan.TIME_EXIT_MS }, dayAligned
        )
    }
}
