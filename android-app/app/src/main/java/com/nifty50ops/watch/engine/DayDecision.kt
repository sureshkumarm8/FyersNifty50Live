package com.nifty50ops.watch.engine

/**
 * TODAY'S DECISION — Kotlin port of services/dayDecision.ts. The plan: only the first GO of
 * the day, act within 3 minutes, never chase 20+ pts, one trade a day, 60-min time exit.
 * Titles and lines match the TypeScript text so the Mac, the PWA and this app say the same.
 * Pure: the clock is passed in.
 */

object Plan {
    const val PM_TREND_FROM_MIN = 11 * 60 + 30
    const val GO_FROM_MIN = 9 * 60 + 20
    const val GO_UNTIL_MIN = 14 * 60 + 45
    const val GO_VALID_MS = 3 * 60_000L
    const val CHASE_PTS = 20.0
    const val TIME_EXIT_MS = 60 * 60_000L
    const val STALE_MS = 90_000L
}

private const val IST_OFFSET_MS = 330 * 60_000L

/** Minutes since IST midnight. */
fun istMinutes(t: Long): Int = (Math.floorMod(t + IST_OFFSET_MS, 86_400_000L) / 60_000L).toInt()

/** HH:MM or HH:MM:SS in IST. */
fun istClock(t: Long, seconds: Boolean = false): String {
    val s = Math.floorMod(t + IST_OFFSET_MS, 86_400_000L) / 1000
    val hh = (s / 3600).toString().padStart(2, '0')
    val mm = ((s % 3600) / 60).toString().padStart(2, '0')
    val ss = (s % 60).toString().padStart(2, '0')
    return if (seconds) "$hh:$mm:$ss" else "$hh:$mm"
}

/** "Fri 25 Dec 2026" in IST — the day a decision belongs to (a replay shows the replayed day). */
fun istDayLabel(t: Long): String = java.time.Instant.ofEpochMilli(t).atZone(java.time.ZoneId.of("Asia/Kolkata"))
    .format(java.time.format.DateTimeFormatter.ofPattern("EEE d MMM yyyy", java.util.Locale.ENGLISH))

/** YYYY-MM-DD in IST. */
fun istDate(t: Long): String = java.time.Instant.ofEpochMilli(t + IST_OFFSET_MS).toString().substring(0, 10)

/** NSE holidays (constants/nseHolidays.ts). Add each new year's list here. */
val NSE_HOLIDAYS = setOf(
    "2026-01-26", "2026-02-17", "2026-03-04", "2026-03-20", "2026-04-03", "2026-04-14", "2026-05-01", "2026-05-27",
    "2026-06-25", "2026-08-15", "2026-10-02", "2026-10-20", "2026-11-08", "2026-11-10", "2026-11-24", "2026-12-25"
)

fun isTradingDay(t: Long): Boolean {
    val dow = java.time.Instant.ofEpochMilli(t + IST_OFFSET_MS).atZone(java.time.ZoneOffset.UTC).dayOfWeek
    if (dow == java.time.DayOfWeek.SATURDAY || dow == java.time.DayOfWeek.SUNDAY) return false
    return istDate(t) !in NSE_HOLIDAYS
}

fun inGoWindow(barStart: Long): Boolean = istMinutes(barStart).let { it >= Plan.GO_FROM_MIN && it <= Plan.GO_UNTIL_MIN }

data class GoRuleInput(
    val side: Side,
    val barAt: Long,
    val close: Double,
    val open: Double?,
    val adv: Double?,
    val dec: Double?,
    val fiveMinCloses: List<Double>,
    val defendedPct: Double?
)

/** Why a confirmation is not a GO (empty = GO). */
fun goBlockers(x: GoRuleInput): List<String> {
    val sign = if (x.side == Side.LONG) 1 else -1
    val out = ArrayList<String>()
    if (!inGoWindow(x.barAt)) out.add("outside 09:20–14:45")
    if (x.open == null || !(sign * (x.close - x.open) > 0)) out.add("against the open")
    if (x.adv != null && x.dec != null && x.adv.isFinite() && x.dec.isFinite() && sign * (x.adv - x.dec) < -5) out.add("breadth against")
    val c = x.fiveMinCloses.takeLast(3)
    val step = if (c.size < 3) 0 else if (c[2] > c[1] && c[1] > c[0]) 1 else if (c[2] < c[1] && c[1] < c[0]) -1 else 0
    val trend = step * sign
    if (if (istMinutes(x.barAt) >= Plan.PM_TREND_FROM_MIN) !(trend > 0) else trend < 0) out.add("5-min trend not with it")
    if (x.defendedPct != null && x.defendedPct.isFinite() && x.defendedPct < 0) out.add("writers pulling out")
    return out
}

enum class OutcomeResult { TARGET, STOP, TIME }
data class Outcome(val result: OutcomeResult, val points: Double, val at: Long)

data class FirstGo(
    val side: Side,
    val wall: Double,
    val entry: Double,
    val stop: Double,
    val target: Double,
    val barAt: Long,
    val confirmedAt: Long,
    val validUntil: Long,
    val chaseLimit: Double,
    val timeExitAt: Long,
    val outcome: Outcome? = null
)

fun makeFirstGo(p: SetupPlan, barAt: Long): FirstGo {
    val sign = if (p.side == Side.LONG) 1 else -1
    val confirmedAt = barAt + 60_000L
    return FirstGo(
        p.side, p.wall, p.entry, p.stop, p.target, barAt, confirmedAt, confirmedAt + Plan.GO_VALID_MS,
        Math.round((p.entry + sign * Plan.CHASE_PTS) * 10).toDouble() / 10.0, confirmedAt + Plan.TIME_EXIT_MS
    )
}

data class TicketView(val loggedAt: Long, val side: Side, val entry: Double?, val stop: Double?, val target: Double?, val closed: Boolean)

enum class DayState { CLOSED, PRE, NO_DATA, WAITING, GO, MISSED, IN_TRADE, DONE, NO_TRADE }
enum class Tone { GO, WAIT, WARN, STOP, DONE, OFF }

data class DayDecision(
    val state: DayState,
    val tone: Tone,
    val title: String,
    val lines: List<String>,
    val asOf: Long,
    val spot: Double?,
    val dataAgeSec: Long?,
    val go: FirstGo?,
    val ticket: TicketView?,
    val onPlan: Boolean?,
    val msLeft: Long?
)

data class DecisionInput(
    val now: Long,
    val tradingDay: Boolean,
    val lastTickAt: Long?,
    val spot: Double?,
    val firstGo: FirstGo?,
    val ticket: TicketView?
)

/** Math.round(n).toLocaleString('en-IN'): 25,380 / 1,23,456. */
fun fmtIn(n: Double?): String {
    if (n == null || !n.isFinite()) return "?"
    val v = Math.round(n)
    val neg = v < 0
    val s = Math.abs(v).toString()
    val grouped = if (s.length <= 3) s else {
        val last3 = s.takeLast(3)
        var rest = s.dropLast(3)
        val parts = ArrayList<String>()
        while (rest.length > 2) { parts.add(0, rest.takeLast(2)); rest = rest.dropLast(2) }
        if (rest.isNotEmpty()) parts.add(0, rest)
        parts.joinToString(",") + "," + last3
    }
    return if (neg) "-$grouped" else grouped
}

private fun signed(n: Double) = "${if (n >= 0) "+" else ""}${num(r1(n))}"

fun decide(x: DecisionInput): DayDecision {
    val m = istMinutes(x.now)
    val dataAgeSec = x.lastTickAt?.let { maxOf(0L, Math.round((x.now - it) / 1000.0)) }
    val live = x.lastTickAt != null && x.now - x.lastTickAt <= Plan.STALE_MS
    val g = x.firstGo
    fun out(state: DayState, tone: Tone, title: String, lines: List<String>, onPlan: Boolean? = null, msLeft: Long? = null) =
        DayDecision(state, tone, title, lines, x.now, x.spot, dataAgeSec, g, x.ticket, onPlan, msLeft)
    val outcomeLine = g?.outcome?.let { "System trade: ${it.result} ${signed(it.points)} pts at ${istClock(it.at)} (for the record, no re-entry)." }

    if (!x.tradingDay) return out(DayState.CLOSED, Tone.OFF, "Market closed today", listOf("No trading today."))
    if (m < 9 * 60) return out(DayState.PRE, Tone.OFF, "Before the open", listOf("Log in (OTP) and start watching before 09:15.", "Keep the phone charged; battery set to Unrestricted."))

    val t = x.ticket
    if (t != null) {
        val onPlan = g != null && t.side == g.side && t.loggedAt >= g.barAt && t.loggedAt <= g.validUntil + 2 * 60_000L
        val planLine = if (g != null) {
            if (onPlan) "On plan: this is today's GO." else "Off plan: today's GO was ${g.side} at ${istClock(g.confirmedAt)}."
        } else "Off plan: there was no GO when this trade was logged."
        if (t.closed || m > 15 * 60 + 30) {
            return out(DayState.DONE, Tone.DONE, "Done for today",
                listOf("You traded today. Close the app.", planLine) + (if (outcomeLine != null && !onPlan) listOf(outcomeLine) else emptyList()), onPlan)
        }
        val exitAt = if (onPlan && g != null) g.timeExitAt else t.loggedAt + Plan.TIME_EXIT_MS
        val lines = listOf(
            "${t.side} · stop ${fmtIn(t.stop)} · target ${fmtIn(t.target)}${if (t.entry != null && t.entry != 0.0) " · entry ${fmtIn(t.entry)}" else ""}",
            if (x.now >= exitAt) "Time exit passed (${istClock(exitAt)}): exit now if still in." else "Time exit ${istClock(exitAt)} if neither is hit.",
            "Stop hit = exit. No arguing, no averaging.",
            planLine,
            "Mark the trade closed when you are out."
        )
        return out(DayState.IN_TRADE, if (x.now >= exitAt) Tone.WARN else Tone.GO, "In trade · ${t.side}", lines, onPlan)
    }

    if (g != null) {
        val sign = if (g.side == Side.LONG) 1 else -1
        val levels = "${g.side} off ${fmtIn(g.wall)} · entry ${fmtIn(g.entry)} · stop ${fmtIn(g.stop)} · target ${fmtIn(g.target)}"
        if (x.now <= g.validUntil) {
            val ran = x.spot != null && sign * (x.spot - g.chaseLimit) > 0
            val stopped = x.spot != null && sign * (x.spot - g.stop) <= 0
            if (ran || stopped) {
                return out(DayState.MISSED, Tone.STOP, "GO void · do not chase", listOf(
                    if (stopped) "Price ${fmtIn(x.spot)} is already through the stop ${fmtIn(g.stop)}."
                    else "Price ${fmtIn(x.spot)} ran past ${fmtIn(g.chaseLimit)} (entry + ${num(Plan.CHASE_PTS)}).",
                    levels, "No trade today. Close the app."
                ))
            }
            val lines = ArrayList<String>()
            if (!live) lines.add("Data is ${dataAgeSec ?: "?"}s old: check the price on Paytm before entering.")
            lines.add(levels)
            lines.add("Enter only if Nifty is ${if (g.side == Side.LONG) "at or below" else "at or above"} ${fmtIn(g.chaseLimit)} and before ${istClock(g.validUntil, true)}.")
            lines.add("Place the stop right after entry. Time exit ${istClock(g.timeExitAt)}.")
            lines.add("Tap \"I entered\" to log the trade.")
            return out(DayState.GO, Tone.GO, "GO · ${g.side} now", lines, msLeft = g.validUntil - x.now)
        }
        return out(DayState.MISSED, Tone.STOP, "Missed · no trade today", listOfNotNull(
            "Today's GO was ${g.side} off ${fmtIn(g.wall)} at ${istClock(g.confirmedAt)}; the window closed at ${istClock(g.validUntil)}.",
            "Skipping a late signal is following the plan. Close the app.",
            outcomeLine
        ))
    }

    if (m > Plan.GO_UNTIL_MIN + 1 + Plan.GO_VALID_MS / 60_000L) return out(DayState.NO_TRADE, Tone.DONE, "No trade today", listOf("No GO came today. Nothing to do."))
    if (m >= 9 * 60 + 15 && !live) {
        return out(DayState.NO_DATA, Tone.WARN, "Feed not live · do not trade", listOf(
            if (x.lastTickAt != null) "Last price ${dataAgeSec}s ago." else "No prices yet today.",
            "Check the connection and the Paytm login. No alerts can come until it is fixed."
        ))
    }
    if (m < Plan.GO_FROM_MIN) return out(DayState.WAITING, Tone.WAIT, "Waiting · window opens 09:20", listOf("Nothing to do. You will get an alarm if a GO comes."))
    return out(DayState.WAITING, Tone.WAIT, "No GO yet · nothing to do", listOf("Do not look for trades. You will get an alarm if a GO comes.", "Signals count until 14:45."))
}
