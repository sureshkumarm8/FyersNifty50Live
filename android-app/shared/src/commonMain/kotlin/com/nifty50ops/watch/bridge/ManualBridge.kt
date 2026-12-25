package com.nifty50ops.watch.bridge

import com.nifty50ops.watch.agent.JournalDraft
import com.nifty50ops.watch.agent.JournalDraftBuilder
import com.nifty50ops.watch.agent.TradeAlertState
import com.nifty50ops.watch.data.SyncWire
import com.nifty50ops.watch.engine.Bar
import com.nifty50ops.watch.engine.FirstGo
import com.nifty50ops.watch.engine.Math
import com.nifty50ops.watch.engine.SetupEvent
import com.nifty50ops.watch.engine.Shadow
import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.Tick
import com.nifty50ops.watch.engine.TradeTicket
import com.nifty50ops.watch.engine.istDate
import com.nifty50ops.watch.engine.istDayLabel
import com.nifty50ops.watch.engine.isTradingDay
import com.nifty50ops.watch.engine.manual.ContextResult
import com.nifty50ops.watch.engine.manual.DEFAULT_CHARGES
import com.nifty50ops.watch.engine.manual.DayLock
import com.nifty50ops.watch.engine.manual.DayRecordTrade
import com.nifty50ops.watch.engine.manual.Excursion
import com.nifty50ops.watch.engine.manual.Feelings
import com.nifty50ops.watch.engine.manual.GateResult
import com.nifty50ops.watch.engine.manual.ManualEngine
import com.nifty50ops.watch.engine.manual.ManualSnapshot
import com.nifty50ops.watch.engine.manual.OnTrack
import com.nifty50ops.watch.engine.manual.Product
import com.nifty50ops.watch.engine.manual.QuickPlan
import com.nifty50ops.watch.engine.manual.RecordTrade
import com.nifty50ops.watch.engine.manual.RoundTrip
import com.nifty50ops.watch.engine.manual.RuleCheck
import com.nifty50ops.watch.engine.manual.StopGuardState
import com.nifty50ops.watch.engine.manual.TicketInput
import com.nifty50ops.watch.engine.manual.TicketResult
import com.nifty50ops.watch.engine.manual.WatchedTrade
import com.nifty50ops.watch.engine.toMinuteBars
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put

/**
 * The iPhone's Manual screen, journal and record, through the same code Android runs
 * (data/WatchRepository.maybeRefreshManual / logManualTicket / saveJournalTrade and data/ManualStore).
 * Swift can't build kotlinx JsonObjects, so rows go in and out as JSON strings (one manual.jsonl line each).
 */
object ManualBridge {
    // ---------- the snapshot pipeline (WatchRepository.maybeRefreshManual) ----------

    /** The open ticket as the trade the guard watches (null when there is none or it is closed). */
    fun watched(ticket: TradeTicket?): WatchedTrade? =
        ticket?.takeIf { !it.closed }?.let { WatchedTrade(it.side, it.entry, it.stop, it.target, it.loggedAt) }

    /** tradeGuard on the last CLOSED 1-min bar and the latest spot of [ticks]. */
    fun stopGuard(watched: WatchedTrade?, ticks: List<Tick>, now: Long): StopGuardState {
        val lastBar = toMinuteBars(ticks).lastOrNull { it.t + 60_000 <= now }
        return ManualEngine.stopGuard(watched, lastBar?.let { it.t to it.c }, ticks.lastOrNull()?.spot, now)
    }

    /** The same guard on the watcher's own 1-min bars (WatchRepository.evaluateTradeWatch), cheap enough for every publish. */
    fun stopGuardOnBars(watched: WatchedTrade?, bars: List<Bar>, spot: Double?, now: Long): StopGuardState {
        val lastBar = bars.lastOrNull { it.t + 60_000 <= now }
        return ManualEngine.stopGuard(watched, lastBar?.let { it.t to it.c }, spot, now)
    }

    /** "Next session Mon 29 Dec 09:15" (WatchRepository.nextOpenLabel). */
    fun nextOpenLabel(now: Long): String {
        var t = now + 86_400_000L
        while (!isTradingDay(t)) t += 86_400_000L
        return "Next session ${istDayLabel(t).substringBeforeLast(' ')} 09:15"
    }

    /** Tickets today: live = max(TICKET rows today, an open/closed ticket on the watcher); replay = the watcher's ticket only. */
    fun tradesToday(practice: Boolean, hasTicket: Boolean, ticketRowsToday: Int): Int =
        if (practice) (if (hasTicket) 1 else 0) else maxOf(ticketRowsToday, if (hasTicket) 1 else 0)

    /** null on failure too: the Manual screen is advisory and an exception must never cross into Swift. */
    fun snapshot(ticks: List<Tick>, now: Long, tradesToday: Int, watched: WatchedTrade?, guard: StopGuardState?, lock: DayLock?): ManualSnapshot? =
        runCatching { ManualEngine.snapshot(ticks, now, tradesToday, 1, watched, guard, lock, nextOpenLabel(now)) }.getOrNull()

    fun dayLock(day: String, record: List<RecordTrade>, stopHitToday: Boolean): DayLock =
        ManualEngine.dayLock(day, record.map { DayRecordTrade(it.date, it.net, it.gross) }, stopHitToday)

    fun onTrack(record: List<RecordTrade>): OnTrack = ManualEngine.onTrack(record)

    // ---------- Plan the trade (ManualScreen.PlanTradeCard) ----------

    /** The ticket as the Manual screen builds it from the form (walls of the chosen side, 1 trade a day, 30 pts planned). */
    fun ticketInput(
        s: ManualSnapshot, side: Side, product: Product, entry: Double, stop: Double?, target: Double?,
        qty: Int?, premiumPerPoint: Double?, premium: Double?, tradesToday: Int
    ): TicketInput {
        val long = side == Side.LONG
        return TicketInput(
            side, product, entry, stop, target,
            nextWall = if (long) s.walls.ceiling else s.walls.floor, supportWall = if (long) s.walls.floor else s.walls.ceiling,
            supportWallOIChangePct = if (long) s.walls.floorOIChangePct else s.walls.ceilingOIChangePct,
            qty = qty ?: 65, premiumPerPoint = premiumPerPoint, premium = premium, charges = DEFAULT_CHARGES,
            tradesToday = tradesToday, maxTradesPerDay = 1, plannedPts = 30.0
        )
    }

    fun checkTicket(input: TicketInput): TicketResult? = runCatching { ManualEngine.checkTicket(input) }.getOrNull()

    /** entryGate with the latest ladder at the snapshot and the one ≥ 5 min before it, and every setup event today. */
    fun entryGate(s: ManualSnapshot, side: Side, entry: Double, stop: Double?, target: Double?, dayTicks: List<Tick>): GateResult? = runCatching {
        val panel = if (side == Side.LONG) s.long else s.short
        val lad = dayTicks.filter { t -> !t.oiLadder.isNullOrEmpty() && t.t <= s.now }
        val events: List<SetupEvent> = s.rows.flatMap { it.events }
        ManualEngine.entryGate(side, s.now, entry, stop, target, panel.context, lad.lastOrNull()?.oiLadder, lad.lastOrNull { t -> t.t <= s.now - 300_000 }?.oiLadder, events)
    }.getOrNull()

    /** "Quick plan from the last 3 bars" (entry rounded to 0.1 as the screen does). */
    fun quickPlan(s: ManualSnapshot, side: Side): QuickPlan? {
        val bars = s.rows.takeLast(3).map { it.h to it.l }
        val q = ManualEngine.quickPlan(side, s.spot, bars, if (side == Side.LONG) s.walls.ceiling else s.walls.floor) ?: return null
        return QuickPlan(Math.round(q.entry * 10) / 10.0, q.stop, q.target, q.note)
    }

    /** The TICKET row of logManualTicket (the Mac Manual tab's fields), one JSON line. */
    fun ticketRow(input: TicketInput, check: TicketResult, gate: GateResult, reason: String?, context: ContextResult?, spot: Double?, now: Long): String = buildJsonObject {
        put("event", "TICKET"); put("timestamp", now); put("side", input.side.name); put("product", input.product.name)
        put("entry", input.entry); put("stop", input.stop); put("target", input.target); put("premium", input.premium)
        put("premiumPerPoint", input.premiumPerPoint); put("qty", input.qty)
        put("checks", buildJsonArray { check.checks.forEach { c -> add(buildJsonObject { put("id", c.id); put("severity", c.severity); put("message", c.message) }) } })
        put("gate", buildJsonArray { gate.items.forEach { g -> add(buildJsonObject { put("id", g.id); put("severity", g.severity); put("message", g.message) }) } })
        put("contextAgainst", context?.against); put("overrideReason", reason?.takeIf { gate.needsReason }); put("spot", spot); put("source", "phone")
    }.toString()

    // ---------- Journal (JournalScreen + saveJournalTrade) ----------

    /** JOURNAL_TRADE data (SyncWire v1.1), as JSON text: what goes to the Mac and into the TRADE row. */
    fun journalTradeData(
        trip: RoundTrip, ex: Excursion, charges: Double?, stop: Double?, feelings: Feelings,
        setupType: String?, setup: String?, confirmed: Boolean?, exitDriver: String?, exitNote: String?,
        rules: List<RuleCheck>, lesson: String?, row: String
    ): String = SyncWire.journalTrade(trip, ex, charges, stop, feelings, setupType, setup, confirmed, exitDriver, exitNote, rules, lesson, row).toString()

    /** Kite "executed orders" text → round trips (JournalScreen: runCatching { pairRoundTrips(parseExecutedOrders(paste)) }). */
    fun journalTrips(text: String): List<RoundTrip> =
        runCatching { ManualEngine.pairRoundTrips(ManualEngine.parseExecutedOrders(text)) }.getOrDefault(emptyList())

    /** {event:'TRADE', timestamp, ...data, source:'phone'} — the phone's manual.jsonl TRADE row. */
    fun tradeRow(dataJson: String, now: Long): String {
        val data = Json.parseToJsonElement(dataJson).jsonObject
        return buildJsonObject { put("event", "TRADE"); put("timestamp", now); data.forEach { (k, v) -> put(k, v) }; put("source", "phone") }.toString()
    }

    /** Today's GO draft for the journal form, when today's GO was entered (WatchRepository.currentJournalDraft, in-memory part). */
    fun journalDraft(day: String, go: FirstGo?, ticket: TradeTicket?, shadow: Shadow?, stopGuardFired: Boolean, lastExitState: TradeAlertState?): JournalDraft? {
        if (go == null || ticket == null || ticket.side != go.side || ticket.loggedAt < go.barAt || istDate(go.barAt) != day) return null
        return JournalDraftBuilder.build(day, go, ticket, shadow, stopGuardFired, lastExitState)
    }

    // ---------- the record (data/ManualStore) ----------

    private fun rows(text: String): List<JsonObject> =
        text.lineSequence().filter { it.isNotBlank() }.mapNotNull { runCatching { Json.parseToJsonElement(it).jsonObject }.getOrNull() }.toList()

    /** TICKET rows in one day's manual.jsonl text. */
    fun ticketCount(fileText: String): Int = rows(fileText).count { it.s("event") == "TICKET" }

    /** A manual.jsonl TRADE row → RecordTrade (as ops/manualRecord.mjs reads the Mac's). */
    internal fun fromTradeRow(day: String, r: JsonObject): RecordTrade {
        val view = r.s("view")?.let { runCatching { Side.valueOf(it) }.getOrNull() }
        val ex = r["excursion"] as? JsonObject
        val spotIn = ex.d("spotIn"); val spotOut = ex.d("spotOut")
        val spotPts = if (spotIn != null && spotOut != null && view != null) Math.round((if (view == Side.LONG) spotOut - spotIn else spotIn - spotOut) * 10) / 10.0 else null
        val gross = r.d("gross"); val charges = r.d("charges")
        val rules = (r["rules"] as? JsonArray)?.mapNotNull { it as? JsonObject } ?: emptyList()
        fun ok(o: JsonObject) = o["ok"]?.takeIf { e -> e !is JsonNull }?.jsonPrimitive?.booleanOrNull
        return RecordTrade(
            date = day, side = view, net = if (gross != null && charges != null) Math.round((gross - charges) * 100) / 100.0 else null,
            gross = if (charges == null) gross else null, spotPts = spotPts,
            rulesKept = rules.count { ok(it) == true },
            rulesBroken = rules.count { ok(it) == false },
            brokenRules = rules.filter { ok(it) == false }.mapNotNull { it.s("rule") },
            exitDriver = r.s("exitDriver")
        )
    }

    /** One line (string form of [fromTradeRow]); null for a line that is not a TRADE row. */
    fun tradeRecord(day: String, line: String): RecordTrade? =
        runCatching { Json.parseToJsonElement(line).jsonObject }.getOrNull()?.takeIf { it.s("event") == "TRADE" }?.let { fromTradeRow(day, it) }

    /** The Mac's 'journal' report body (ops/manualRecord.mjs rows) → (date + entry HH:MM key, RecordTrade). */
    private fun macRecord(reportBody: String?): List<Pair<String, RecordTrade>> = runCatching {
        Json.parseToJsonElement(reportBody ?: "[]").jsonArray.map { e ->
            val o = e.jsonObject
            val key = "${o.s("date")} ${(o.s("entryTime") ?: "").take(5)}"
            key to RecordTrade(
                o.s("date") ?: "", o.s("side")?.let { runCatching { Side.valueOf(it) }.getOrNull() }, o.d("net"), o.d("gross"), o.d("spotPts"),
                o["rulesKept"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.intOrNull ?: 0, o["rulesBroken"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.intOrNull ?: 0,
                (o["brokenRules"] as? JsonArray)?.mapNotNull { it.takeIf { x -> x !is JsonNull }?.jsonPrimitive?.content }, o.s("exitDriver")
            )
        }
    }.getOrDefault(emptyList())

    /**
     * Phone + Mac trades, one per (date, entry HH:MM); the Mac's copy wins (it is the journal of record).
     * [phoneFiles]: day → that day's manual.jsonl text.
     */
    fun mergedRecord(phoneFiles: Map<String, String>, macReportBody: String?): List<RecordTrade> {
        val mac = macRecord(macReportBody)
        val keys = mac.map { it.first }.toSet()
        val phone = phoneFiles.entries.sortedBy { it.key }.flatMap { (day, text) ->
            rows(text).filter { it.s("event") == "TRADE" }.map { r -> "$day ${(r.s("entryTime") ?: "").take(5)}" to fromTradeRow(day, r) }
        }
        return (mac.map { it.second } + phone.filter { it.first !in keys }.map { it.second }).sortedByDescending { it.date }
    }

    private fun JsonObject?.s(k: String) = this?.get(k)?.takeIf { it !is JsonNull }?.jsonPrimitive?.content
    private fun JsonObject?.d(k: String) = this?.get(k)?.takeIf { it !is JsonNull }?.jsonPrimitive?.doubleOrNull
}
