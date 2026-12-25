package com.nifty50ops.watch.engine.manual

import com.nifty50ops.watch.engine.Math
import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.fmtIn
import com.nifty50ops.watch.engine.num
import com.nifty50ops.watch.engine.r1

/** Ports of services/tradeTicket.ts (checkTicket) and services/tradeGuard.ts (stopGuard, dayLock). */
internal object TradePorts {
    /** JS truthiness for a number: null, 0 and NaN are false. */
    private fun truthy(d: Double?) = d != null && d != 0.0 && !d.isNaN()

    fun checkTicket(t: TicketInput): TicketResult {
        val sign = if (t.side == Side.LONG) 1 else -1
        val checks = ArrayList<TicketCheck>()
        fun add(id: String, sev: String, msg: String) { checks += TicketCheck(id, sev, msg) }

        add("daily", if (t.tradesToday >= t.maxTradesPerDay) "BLOCK" else "OK",
            if (t.tradesToday >= t.maxTradesPerDay) "Day done: ${t.tradesToday}/${t.maxTradesPerDay} trade(s) taken. Your system stops here."
            else "Trade ${t.tradesToday + 1} of ${t.maxTradesPerDay} today.")
        add("product", if (t.product == Product.MIS) "OK" else "WARN",
            if (t.product == Product.MIS) "MIS: auto square-off at 15:20 is your safety net." else "NRML: not squared off automatically. Close it yourself; nothing carries overnight.")

        var risk: Double? = null
        if (t.stop == null || !t.stop.isFinite()) add("stop", "BLOCK", "No stop. Write the Nifty level first (e.g. wall - 5).")
        else if (sign * (t.entry - t.stop) <= 0) add("stop", "BLOCK", "Stop ${num(t.stop)} is on the wrong side of entry ${num(t.entry)} for a ${t.side.name}.")
        else {
            risk = r1(sign * (t.entry - t.stop))
            val beyondWall = t.supportWall != null && sign * (t.supportWall - t.stop) > 0
            add("stop", "OK", "Stop ${num(t.stop)}: ${num(risk)} pts${if (beyondWall) ", beyond the ${num(t.supportWall!!)} wall" else ""}.")
        }

        var reward: Double? = null
        if (t.target == null || !t.target.isFinite()) add("target", "BLOCK", "No target. Write the Nifty level (+30 pts, or 5 before the next wall).")
        else if (sign * (t.target - t.entry) <= 0) add("target", "BLOCK", "Target ${num(t.target)} is not beyond entry ${num(t.entry)}. The plan does not fit the trade.")
        else {
            reward = r1(sign * (t.target - t.entry))
            add("target", if (reward < t.plannedPts * 0.5) "WARN" else "OK", "Target ${num(t.target)}: ${num(reward)} pts.")
        }

        var room: Double? = null
        if (t.nextWall != null && t.nextWall.isFinite()) {
            room = r1(sign * (t.nextWall - t.entry))
            val nw = num(t.nextWall)
            if (room <= 0) add("room", "WARN", "Price is already through the $nw wall.")
            else if (room < t.plannedPts) add("room", "WARN", "Only ${num(room)} pts to the $nw wall: under your ${num(t.plannedPts)}-pt rule.")
            else add("room", "OK", "${num(room)} pts of room to the $nw wall.")
            if (t.target != null && room > 0 && sign * (t.target - t.nextWall) > 0) add("wall", "WARN", "Target ${num(t.target)} is past the $nw wall. Writers defend walls; consider wall - 5.")
        } else add("room", "WARN", "Next wall unknown. Check Sensibull before entering.")

        if (t.supportWallOIChangePct != null && t.supportWallOIChangePct <= 0) {
            add("wall", "WARN", "Writers at the ${t.supportWall?.let { num(it) } ?: ""} wall are leaving (${num(t.supportWallOIChangePct)}%). Undefended walls lost most often in the replay.")
        }

        val rr = if (truthy(risk) && truthy(reward)) r1(reward!! / risk!!) else null
        if (rr != null) add("rr", if (rr < 0.8) "WARN" else "OK", "Reward/risk ${num(rr)}.")

        val ppp = if (t.premiumPerPoint != null && t.premiumPerPoint > 0) t.premiumPerPoint else null
        val netIfTarget = if (ppp != null && reward != null) Math.round(reward * ppp * t.qty - t.charges).toDouble() else null
        val netIfStop = if (ppp != null && risk != null) Math.round(-risk * ppp * t.qty - t.charges).toDouble() else null
        val premiumStop = if (ppp != null && risk != null && truthy(t.premium)) r1(t.premium!! - risk * ppp) else null
        val premiumTarget = if (ppp != null && reward != null && truthy(t.premium)) r1(t.premium!! + reward * ppp) else null
        val breakEven = if (netIfTarget != null && netIfStop != null && netIfTarget > 0) Math.round((-netIfStop / (netIfTarget - netIfStop)) * 1000) / 10.0 else null

        return TicketResult(checks, checks.none { it.severity == "BLOCK" }, risk, reward, rr, room, netIfTarget, netIfStop, premiumStop, premiumTarget, breakEven)
    }

    private const val TIME_CHECK_MIN = 15
    private const val TIME_CHECK_PROGRESS = 10
    private const val HARD_STOP_PTS = 8

    fun stopGuard(w: WatchedTrade?, bar: Pair<Long, Double>?, spot: Double?, now: Long): StopGuardState {
        if (w == null) return StopGuardState("NONE", "")
        val sign = if (w.side == Side.LONG) 1 else -1
        val atTruthy = w.at != null && w.at != 0L
        if (w.stop != null && bar != null && (!atTruthy || bar.first + 60_000 > w.at!!) && sign * (bar.second - w.stop) < 0) {
            return StopGuardState("STOP_HIT", "A 1-min bar closed at ${Math.round(bar.second)}, through your ${num(w.stop)} stop. Exit now. The stop does not move to the next wall.")
        }
        if (w.stop != null && spot != null) {
            val through = Math.round(sign * (w.stop - spot) * 10) / 10.0
            if (through >= HARD_STOP_PTS) return StopGuardState("STOP_HIT", "Spot ${Math.round(spot)} is ${Math.round(through)} pts through your ${num(w.stop)} stop. Exit now; don't wait for the bar to close.")
            if (through > 0) return StopGuardState("STOP_TOUCHED", "Spot ${Math.round(spot)} is through your ${num(w.stop)} stop. If this 1-min bar closes here, it's a STOP HIT: have the exit ready.")
        }
        if (atTruthy && w.entry != null && spot != null && now - w.at!! >= TIME_CHECK_MIN * 60_000L) {
            val pts = Math.round(sign * (spot - w.entry))
            if (pts < TIME_CHECK_PROGRESS) {
                return StopGuardState("TIME_CHECK", "${Math.floorDiv(now - w.at, 60_000L)} min in and ${if (pts >= 0) "+" else ""}$pts pts. Your winners moved within 10 min; a trade still waiting is a hope trade. Exit?")
            }
        }
        return StopGuardState("OK", "")
    }

    fun dayLock(today: String, record: List<DayRecordTrade>?, stopHitToday: Boolean): DayLock {
        val mine = (record ?: emptyList()).filter { it.date == today }
        val money = mine.mapNotNull { it.net ?: it.gross }
        val netToday = if (money.isNotEmpty()) Math.round(money.fold(0.0) { a, b -> a + b }).toDouble() else null
        val lost = money.any { it < 0 }
        if (lost || stopHitToday) {
            val amount = if (netToday != null && netToday < 0) "down ₹${fmtIn(Math.abs(netToday))}" else "a stop was hit"
            return DayLock(true, mine.size, netToday, "Day closed: $amount. No recovery trade; the money comes back on a fresh day. See you tomorrow.")
        }
        return DayLock(false, mine.size, netToday, "")
    }
}
