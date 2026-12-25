package com.nifty50ops.watch.engine.manual

import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.Tick
import com.nifty50ops.watch.engine.num
import java.math.BigDecimal
import java.math.RoundingMode

/** Port of services/manualJournal.ts — Kite "Executed orders" → round trips → journal row + rules. */
internal object JournalPort {
    private val LINE = Regex("""(\d{1,2}:\d{2}:\d{2})\s+(BUY|SELL)\s+(.+?)\s+(MIS|NRML|CNC)\s+(\d+)\s*/\s*(\d+)\s+([\d,]+(?:\.\d+)?)\s+COMPLETE""", RegexOption.IGNORE_CASE)
    private val OPT = Regex("""(\d{4,6})\s+(CE|PE)\b""", RegexOption.IGNORE_CASE)

    /** JS Number.prototype.toFixed: the exact binary value, ties away from zero (positives: up). */
    fun toFixed(d: Double, n: Int): String = BigDecimal(d).setScale(n, RoundingMode.HALF_UP).toPlainString()

    fun parseExecutedOrders(text: String): List<Fill> {
        val fills = ArrayList<Fill>()
        for (raw in text.split('\n')) {
            val m = LINE.find(raw.replace('\t', ' ')) ?: continue
            val g = m.groupValues
            val instrument = g[3].replace(Regex("\\s+"), " ").trim()
            val opt = OPT.find(instrument)
            fills += Fill(
                time = g[1].padStart(8, '0'), side = g[2].uppercase(), instrument = instrument,
                strike = opt?.groupValues?.get(1)?.toDouble(), optionType = opt?.groupValues?.get(2)?.uppercase(),
                product = g[4].uppercase(), qty = g[5].toInt(), price = g[7].replace(",", "").toDouble()
            )
        }
        return fills.sortedBy { it.time } // stable, as Array.prototype.sort with localeCompare on HH:MM:SS
    }

    private fun secs(hms: String): Long { val (h, m, s) = hms.split(':').map { it.toLong() }; return h * 3600 + m * 60 + s }

    private class Open(val f: Fill, var qty: Int)

    fun pairRoundTrips(fills: List<Fill>): List<RoundTrip> {
        val open = LinkedHashMap<String, ArrayDeque<Open>>()
        val trips = ArrayList<RoundTrip>()
        for (f in fills) {
            val book = open.getOrPut(f.instrument) { ArrayDeque() }
            val opposite = book.isNotEmpty() && book.first().f.side != f.side
            if (!opposite) { book.addLast(Open(f, f.qty)); continue }
            var remaining = f.qty
            while (remaining > 0 && book.isNotEmpty()) {
                val o = book.first()
                val q = minOf(o.qty, remaining)
                val long = o.f.side == "BUY"
                val entryPrice = o.f.price
                val exitPrice = f.price
                trips += RoundTrip(
                    instrument = f.instrument, strike = f.strike, optionType = f.optionType,
                    view = if (f.optionType == null) null else if ((f.optionType == "CE") == long) Side.LONG else Side.SHORT,
                    product = o.f.product, qty = q, entryTime = o.f.time, exitTime = f.time, entryPrice = entryPrice, exitPrice = exitPrice,
                    gross = Math.round((if (long) exitPrice - entryPrice else entryPrice - exitPrice) * q * 100) / 100.0,
                    heldSec = secs(f.time) - secs(o.f.time)
                )
                o.qty -= q
                remaining -= q
                if (o.qty == 0) book.removeFirst()
            }
            if (remaining > 0) book.addLast(Open(f, remaining))
        }
        return trips
    }

    fun measureExcursion(trip: RoundTrip, day: String, ticks: List<Tick>): Excursion {
        fun at(hms: String) = java.time.OffsetDateTime.parse("${day}T${hms}+05:30").toInstant().toEpochMilli()
        val t0 = at(trip.entryTime)
        val t1 = at(trip.exitTime)
        fun near(t: Long): Double? {
            var best: Tick? = null
            for (k in ticks) if (best == null || Math.abs(k.t - t) < Math.abs(best.t - t)) best = k
            return if (best != null && Math.abs(best.t - t) <= 90_000) best.spot else null
        }
        val inHold = ticks.filter { it.t in t0..t1 }
        val spotIn = near(t0)
        val spotOut = near(t1)
        if (spotIn == null || trip.view == null) return Excursion(spotIn, spotOut, null, null, inHold.size)
        val sign = if (trip.view == Side.LONG) 1 else -1
        val moves = inHold.map { sign * (it.spot - spotIn) }
        fun r1(n: Double) = Math.round(n * 10) / 10.0
        return Excursion(spotIn, spotOut,
            if (moves.isNotEmpty()) r1(maxOf(0.0, moves.max())) else null,
            if (moves.isNotEmpty()) r1(minOf(0.0, moves.min())) else null,
            inHold.size)
    }

    /** JS String(v) for the journal's q(): null/'' → '?', numbers as JS prints them. */
    private fun q(v: Any?): String = when (v) {
        null -> "?"
        is String -> if (v.isEmpty()) "?" else v
        is Double -> num(v)
        is Long, is Int -> v.toString()
        is Side -> v.name
        else -> v.toString()
    }

    fun journalRow(day: String, n: Int, trip: RoundTrip, ex: Excursion, opts: JournalOpts): String {
        val strikeLabel = if (trip.strike != null && trip.strike != 0.0) "${num(trip.strike)} ${trip.optionType}" else trip.instrument
        val pctMove = Math.round(((trip.exitPrice - trip.entryPrice) / trip.entryPrice) * 1000) / 10.0
        val net = if (opts.charges == null) "gross ${if (trip.gross >= 0) "+" else ""}₹${toFixed(trip.gross, 2)} (net ?)"
                  else "**${if (trip.gross - opts.charges >= 0) "+" else ""}₹${toFixed(trip.gross - opts.charges, 2)}** (gross ${toFixed(trip.gross, 2)} − charges ${toFixed(opts.charges, 2)})"
        val f = opts.feelings
        // JS `x && Math.round(x)`: null stays null, 0 stays 0
        fun roundOrSelf(x: Double?): Any? = if (x == null) null else if (x == 0.0) 0L else Math.round(x)
        val cells = listOf(
            day, n.toString(), "${trip.entryTime}→${trip.exitTime}", "${q(trip.view)} · $strikeLabel (${trip.product})",
            "~${q(roundOrSelf(ex.spotIn))}→~${q(roundOrSelf(ex.spotOut))}",
            "${num(trip.entryPrice)}→${num(trip.exitPrice)}", trip.qty.toString(), net,
            "spot MFE ${q(ex.mfe)} / MAE ${q(ex.mae)} (prem ${if (pctMove >= 0) "+" else ""}${num(pctMove)}%)",
            q(opts.setup), q(f.before), q(f.worst), "${q(f.after)}${if (f.words.isNotEmpty()) " ${f.words}" else ""}",
            q(opts.exitDriver), "${if (opts.stop != null && opts.stop != 0.0) "stop ${num(opts.stop)} · " else "stop ? · "}${q(opts.rulesKept)}", q(opts.lesson)
        )
        return cells.fold("|") { row, cell -> "$row $cell |" }
    }

    fun stopProblem(view: Side?, spotIn: Double?, stop: Double?): String {
        if (stop == null) return "No stop entered."
        if (view == null || spotIn == null) return ""
        if (view == Side.LONG && stop >= spotIn) return "A LONG's stop must be below the entry (~${Math.round(spotIn)}). Typo?"
        if (view == Side.SHORT && stop <= spotIn) return "A SHORT's stop must be above the entry (~${Math.round(spotIn)}). Typo?"
        if (Math.abs(spotIn - stop) > 120) return "Stop is ${Math.round(Math.abs(spotIn - stop))} pts away. Intended?"
        return ""
    }

    fun scoreRules(trip: RoundTrip, tradeNo: Int, stop: Double?, spotIn: Double?, confirmed: Boolean?): List<RuleCheck> {
        val sp = stopProblem(trip.view, spotIn, stop)
        return listOf(
            RuleCheck("1/day", tradeNo == 1, if (tradeNo == 1) "" else "trade #$tradeNo today"),
            RuleCheck("stop", stop != null && sp.isEmpty(), if (stop == null) "none" else if (sp.isNotEmpty()) "invalid" else num(stop)),
            RuleCheck("confirmed", confirmed, if (confirmed == null) "?" else ""),
            RuleCheck("product", if (trip.product == "MIS") true else null, if (trip.product == "MIS") "" else "${trip.product} (accepted)")
        )
    }

    fun rulesText(rules: List<RuleCheck>): String =
        rules.joinToString(" · ") { "${it.rule} ${if (it.ok == true) "✅" else if (it.ok == false) "❌" else "⚠"}${if (it.note.isNotEmpty()) " ${it.note}" else ""}" }

    fun missingFields(d: MissingInput): List<String> {
        val out = ArrayList<String>()
        if (d.charges == null) out += "charges"
        if (d.stop == null) out += "stop"
        if (d.setupType.isEmpty()) out += "setup"
        if (d.exitDriver.isEmpty()) out += "exit driver"
        if (d.before == null || d.worst == null || d.after == null) out += "feelings"
        if (d.lesson.isBlank()) out += "lesson"
        return out
    }
}
