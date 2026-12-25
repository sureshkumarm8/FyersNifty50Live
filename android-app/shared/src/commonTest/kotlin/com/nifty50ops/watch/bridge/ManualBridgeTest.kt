package com.nifty50ops.watch.bridge

import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.Tick
import com.nifty50ops.watch.engine.TradeTicket
import com.nifty50ops.watch.engine.manual.Excursion
import com.nifty50ops.watch.engine.manual.Feelings
import com.nifty50ops.watch.engine.manual.Product
import com.nifty50ops.watch.engine.manual.RoundTrip
import com.nifty50ops.watch.engine.manual.RuleCheck
import com.nifty50ops.watch.engine.readGolden
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class ManualBridgeTest {
    private fun ticks(day: String): List<Tick> = readGolden("golden/$day.ticks.jsonl").lines().filter { it.isNotBlank() }.map {
        val o = Json.parseToJsonElement(it).jsonObject
        fun d(k: String) = o[k]?.takeIf { e -> e !is JsonNull }?.jsonPrimitive?.doubleOrNull
        Tick(o["t"]!!.jsonPrimitive.longOrNull!!, d("spot")!!, o["oiLadder"]?.takeIf { e -> e !is JsonNull }?.jsonPrimitive?.content, d("open"), d("adv"), d("dec"))
    }

    @Test
    fun snapshotPlanAndTicketRowOnAReplayedDay() {
        val tk = ticks("2026-12-24")
        val now = tk.first { it.t >= tk.first().t + 90 * 60_000 }.t
        val guard = ManualBridge.stopGuard(null, tk, now)
        val lock = ManualBridge.dayLock("2026-12-24", emptyList(), false)
        val s = assertNotNull(ManualBridge.snapshot(tk, now, 0, null, guard, lock))
        assertTrue(s.rows.isNotEmpty())
        assertTrue(ManualBridge.nextOpenLabel(now).startsWith("Next session "))

        val q = ManualBridge.quickPlan(s, Side.SHORT)
        val entry = q?.entry ?: s.spot!!
        assertEquals(entry, kotlin.math.round(entry * 10) / 10.0)
        val input = ManualBridge.ticketInput(s, Side.SHORT, Product.MIS, entry, q?.stop ?: (entry + 20), q?.target ?: (entry - 40), null, 0.5, null, 0)
        assertEquals(65, input.qty); assertEquals(30.0, input.plannedPts); assertEquals(1, input.maxTradesPerDay)
        assertEquals(s.walls.floor, input.nextWall); assertEquals(s.walls.ceiling, input.supportWall)
        val check = assertNotNull(ManualBridge.checkTicket(input))
        val gate = assertNotNull(ManualBridge.entryGate(s, Side.SHORT, input.entry, input.stop, input.target, tk))

        val row = Json.parseToJsonElement(ManualBridge.ticketRow(input, check, gate, "why not", s.short.context, s.spot, now)).jsonObject
        assertEquals("TICKET", row["event"]!!.jsonPrimitive.content)
        assertEquals("SHORT", row["side"]!!.jsonPrimitive.content)
        assertEquals("MIS", row["product"]!!.jsonPrimitive.content)
        assertEquals("phone", row["source"]!!.jsonPrimitive.content)
        assertEquals(now, row["timestamp"]!!.jsonPrimitive.longOrNull)
        assertEquals(check.checks.size, row["checks"]!!.jsonArray.size)
        assertEquals(gate.items.size, row["gate"]!!.jsonArray.size)
        if (gate.needsReason) assertEquals("why not", row["overrideReason"]!!.jsonPrimitive.content) else assertEquals(JsonNull, row["overrideReason"])
        assertEquals(1, ManualBridge.ticketCount(row.toString() + "\n\n" + """{"event":"TRADE"}""" + "\nnot json\n"))
    }

    @Test
    fun noSnapshotBeforeTheSessionAndGuardWatchesTheOpenTicket() {
        val tk = ticks("2026-12-24")
        assertNull(ManualBridge.snapshot(emptyList(), tk.first().t, 0, null, null, null))
        val open = TradeTicket(tk.first().t, Side.LONG, 100.0, 90.0, 130.0)
        assertEquals(Side.LONG, ManualBridge.watched(open)!!.side)
        open.closed = true
        assertNull(ManualBridge.watched(open))
        assertEquals(1, ManualBridge.tradesToday(practice = true, hasTicket = true, ticketRowsToday = 5))
        assertEquals(5, ManualBridge.tradesToday(practice = false, hasTicket = true, ticketRowsToday = 5))
        assertEquals(1, ManualBridge.tradesToday(practice = false, hasTicket = true, ticketRowsToday = 0))
    }

    @Test
    fun journalTripsFromKitePasteAndJunk() {
        val paste = "09:42:07\tSELL\tNIFTY 1st w DEC 25750 CE NFO\tNRML\t65 / 65\t236.15\tCOMPLETE\n" +
            "09:31:55    BUY    NIFTY 1st w DEC 25750 CE NFO    NRML    65 / 65    216.65     COMPLETE"
        val trips = ManualBridge.journalTrips(paste)
        assertEquals(1, trips.size)
        assertEquals(Side.LONG, trips[0].view); assertEquals(1267.5, trips[0].gross, 1e-9); assertEquals(612L, trips[0].heldSec)
        assertTrue(ManualBridge.journalTrips("").isEmpty())
        assertTrue(ManualBridge.journalTrips("09:31:55 BUY X MIS 99999999999 / 1 1.0 COMPLETE").isEmpty())   // qty overflow is caught
    }

    @Test
    fun journalTradeRowAndRecord() {
        val trip = RoundTrip("NIFTY 25400 PE", 25400.0, "PE", Side.SHORT, "MIS", 65, "10:05:12", "10:31:40", 100.0, 120.0, 1300.0, 1588)
        val data = ManualBridge.journalTradeData(trip, Excursion(25410.0, 25380.25, 40.0, -5.0, 12), 85.0, 25430.0, Feelings(2, 3, 1, "calm"),
            "FADE", "Fade the ceiling: GO", true, "PLAN", "Target", listOf(RuleCheck("Waited for GO", true, ""), RuleCheck("One trade", false, "two"), RuleCheck("Unknown", null, "")), "patience", "row")
        val line = ManualBridge.tradeRow(data, 1798090000000L)
        val o = Json.parseToJsonElement(line).jsonObject
        assertEquals("TRADE", o["event"]!!.jsonPrimitive.content)
        assertEquals("phone", o["source"]!!.jsonPrimitive.content)
        assertEquals("NIFTY 25400 PE", o["instrument"]!!.jsonPrimitive.content)
        assertEquals(JsonPrimitive(1798090000000L), o["timestamp"])

        val r = assertNotNull(ManualBridge.tradeRecord("2026-12-24", line))
        assertEquals(Side.SHORT, r.side)
        assertEquals(29.8, r.spotPts)               // 25410 - 25380.25, to 0.1
        assertEquals(1215.0, r.net); assertNull(r.gross)
        assertEquals(1, r.rulesKept); assertEquals(1, r.rulesBroken)   // ok:null is neither
        assertEquals(listOf("One trade"), r.brokenRules)
        assertEquals("PLAN", r.exitDriver)
        assertNull(ManualBridge.tradeRecord("2026-12-24", """{"event":"TICKET"}"""))
    }

    @Test
    fun mergedRecordMacWinsPerDateAndEntryMinute() {
        val phone = mapOf(
            "2026-12-23" to """{"event":"TRADE","view":"LONG","entryTime":"10:05:12","gross":500,"charges":85,"rules":[]}""" + "\n" +
                """{"event":"TRADE","view":"SHORT","entryTime":"13:00:00","gross":-200,"rules":[]}""" + "\n",
            "2026-12-24" to """{"event":"TICKET","side":"LONG"}""" + "\n"
        )
        val mac = """[{"date":"2026-12-23","entryTime":"10:05","side":"LONG","net":999,"gross":1100,"spotPts":12.5,"rulesKept":3,"rulesBroken":0,"brokenRules":[],"exitDriver":"PLAN"},
            {"date":"2026-12-24","entryTime":"09:40","side":"SHORT","net":-50,"gross":35,"spotPts":-4,"rulesKept":1,"rulesBroken":1,"brokenRules":["Chased"]}]"""
        val rec = ManualBridge.mergedRecord(phone, mac)
        assertEquals(3, rec.size)
        assertEquals("2026-12-24", rec[0].date)
        val d23 = rec.filter { it.date == "2026-12-23" }
        assertEquals(999.0, d23.first { it.side == Side.LONG }.net)        // the Mac's copy, not the phone's 415
        assertEquals(-200.0, d23.first { it.side == Side.SHORT }.gross)    // phone-only trade kept (no charges → gross)
        assertEquals(2, ManualBridge.mergedRecord(phone, "not json").size)
        assertFalse(ManualBridge.mergedRecord(emptyMap(), null).isNotEmpty())
        val lock = ManualBridge.dayLock("2026-12-24", rec, false)
        assertNotNull(lock)
        assertNotNull(ManualBridge.onTrack(rec))
    }
}
