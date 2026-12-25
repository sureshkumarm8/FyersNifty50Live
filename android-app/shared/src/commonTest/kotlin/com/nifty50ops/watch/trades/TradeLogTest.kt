package com.nifty50ops.watch.trades

import com.nifty50ops.watch.bridge.AppBridge
import com.nifty50ops.watch.bridge.TradesBridge
import com.nifty50ops.watch.engine.Plan
import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.Tick
import com.nifty50ops.watch.engine.istEpochMs
import com.nifty50ops.watch.engine.readGolden
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.intOrNull
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class TradeLogTest {
    private fun istMs(day: String, hms: String): Long = istEpochMs(day, hms)

    private fun golden20261224Ticks(): Pair<String, List<Tick>> {
        val raw = readGolden("golden/2026-12-24.ticks.jsonl")
        return raw to AppBridge.parseTicks(raw)
    }

    @Test
    fun winningShort_onGolden20261224() {
        val day = "2026-12-24"
        val (ticksRaw, ticks) = golden20261224Ticks()
        val goBarAt = istMs(day, "09:56:00")
        val confirmedAt = goBarAt + 60_000L
        val validUntil = confirmedAt + Plan.GO_VALID_MS
        val enteredAt = istMs(day, "09:57:30")
        val targetAlertAt = istMs(day, "10:14:30")
        val exitAt = istMs(day, "10:15:00")

        val events = listOf(
            TradeEvent.Go(confirmedAt, goBarAt, Side.SHORT, 25400.0, 25390.6, 25405.0, 25360.6, validUntil),
            TradeEvent.Entered(enteredAt, Side.SHORT, 25390.6, 25405.0, 25360.6, goBarAt, onPlan = true),
            TradeEvent.Alert(targetAlertAt, TradeAlertKind.TARGET, 25360.0, "TARGET reached"),
            TradeEvent.Exit(exitAt, 25360.0, "USER")
        )

        val records = TradeLog.build(day, events, ticks, now = exitAt)
        assertEquals(1, records.size)
        val r = records[0]
        assertEquals(day, r.day)
        assertEquals(Side.SHORT, r.side)
        assertEquals(TradeResult.TARGET, r.result)
        assertEquals(30.6, r.pts!!, 0.0)
        assertNull(r.livePts)
        assertEquals(17, r.heldMin)
        assertTrue(r.mfe != null && r.mfe!! >= 30.6, "expected MFE >= 30.6, got ${r.mfe}")
        assertTrue(r.mae != null && r.mae!! <= 0.0, "expected MAE <= 0.0, got ${r.mae}")
        assertEquals(true, r.followedPlan.inWindow)
        assertEquals(true, r.followedPlan.stopKept)
        assertTrue(r.followedPlan.oneTradeADay)
        assertTrue(r.followedPlan.allKept)

        // timeline order: GO -> ENTERED -> ALERT(TARGET) -> EXIT
        assertEquals(
            listOf(TimelineKind.GO, TimelineKind.ENTERED, TimelineKind.ALERT, TimelineKind.EXIT),
            r.timeline.map { it.kind }
        )
        assertEquals(TradeAlertKind.TARGET, r.timeline[2].alertKind)
        assertTrue(r.timeline[1].text.contains("on plan"))

        // Bridge JSON parity
        val eventsJsonl = events.joinToString("\n") { TradeEventCodec.encodeLine(it) }
        val jsonText = TradesBridge.records(day, eventsJsonl, ticksRaw, exitAt)
        val arr = Json.parseToJsonElement(jsonText).jsonArray
        assertEquals(1, arr.size)
        val obj = arr[0].jsonObject
        assertEquals("SHORT", obj["side"]!!.jsonPrimitive.content)
        assertEquals("TARGET", obj["result"]!!.jsonPrimitive.content)
        assertEquals(30.6, obj["pts"]!!.jsonPrimitive.doubleOrNull!!, 0.0)
        assertEquals(17, obj["heldMin"]!!.jsonPrimitive.intOrNull)
        assertEquals(true, obj["followedPlan"]!!.jsonObject["allKept"]!!.jsonPrimitive.booleanOrNull)
        assertEquals(4, obj["timeline"]!!.jsonArray.size)
    }

    @Test
    fun stoppedLong_checksStopKeptWithinAndBeyond8Pts() {
        val day = "2026-12-23"
        val barAt = istMs(day, "09:40:00")
        val confirmedAt = barAt + 60_000L
        val validUntil = confirmedAt + Plan.GO_VALID_MS
        val enteredAt = istMs(day, "09:41:30")
        val ticks = listOf(
            Tick(enteredAt, 25000.0, null, null, null, null),
            Tick(istMs(day, "09:45:00"), 25008.5, null, null, null, null),
            Tick(istMs(day, "09:48:00"), 24982.0, null, null, null, null),
            Tick(istMs(day, "09:50:00"), 24975.0, null, null, null, null)
        )

        // Exit 5 pts past stop (<= 8 pts): stopKept = true
        val okEvents = listOf(
            TradeEvent.Go(confirmedAt, barAt, Side.LONG, 24990.0, 25000.0, 24980.0, 25030.0, validUntil),
            TradeEvent.Entered(enteredAt, Side.LONG, 25000.0, 24980.0, 25030.0, barAt, onPlan = true),
            TradeEvent.Alert(istMs(day, "09:48:00"), TradeAlertKind.STOP_TOUCHED, 24980.0, "STOP TOUCHED"),
            TradeEvent.Alert(istMs(day, "09:49:00"), TradeAlertKind.STOP_HIT, 24975.0, "STOP HIT"),
            TradeEvent.Exit(istMs(day, "09:50:00"), 24975.0, "USER")
        )
        val ok = TradeLog.build(day, okEvents, ticks, istMs(day, "09:50:00")).single()
        assertEquals(TradeResult.STOP, ok.result)
        assertEquals(-25.0, ok.pts!!, 0.0)
        assertEquals(8.5, ok.mfe!!, 0.0)
        assertEquals(-25.0, ok.mae!!, 0.0)
        assertEquals(true, ok.followedPlan.stopKept)
        assertTrue(ok.followedPlan.allKept)

        // Exit 12 pts past stop (> 8 pts): stopKept = false
        val slipEvents = okEvents.dropLast(1) + TradeEvent.Exit(istMs(day, "09:52:00"), 24968.0, "USER")
        val slipped = TradeLog.build(day, slipEvents, ticks, istMs(day, "09:52:00")).single()
        assertEquals(TradeResult.STOP, slipped.result)
        assertEquals(-32.0, slipped.pts!!, 0.0)
        assertEquals(false, slipped.followedPlan.stopKept)
        assertFalse(slipped.followedPlan.allKept)
    }

    @Test
    fun manualExit_betweenStopAndTarget() {
        val day = "2026-12-22"
        val barAt = istMs(day, "10:00:00")
        val confirmedAt = barAt + 60_000L
        val validUntil = confirmedAt + Plan.GO_VALID_MS
        val enteredAt = istMs(day, "10:02:00")
        val exitAt = istMs(day, "10:12:00")
        val ticks = listOf(
            Tick(enteredAt, 25100.0, null, null, null, null),
            Tick(istMs(day, "10:06:00"), 25115.2, null, null, null, null),
            Tick(istMs(day, "10:09:00"), 25094.8, null, null, null, null),
            Tick(exitAt, 25109.4, null, null, null, null)
        )
        val events = listOf(
            TradeEvent.Go(confirmedAt, barAt, Side.LONG, 25090.0, 25100.0, 25080.0, 25130.0, validUntil),
            TradeEvent.Entered(enteredAt, Side.LONG, 25100.0, 25080.0, 25130.0, barAt, onPlan = true),
            TradeEvent.Exit(exitAt, 25109.4, "USER")
        )
        val r = TradeLog.build(day, events, ticks, exitAt).single()
        assertEquals(TradeResult.MANUAL, r.result)
        assertEquals(9.4, r.pts!!, 0.0)
        assertEquals(15.2, r.mfe!!, 0.0)
        assertEquals(-5.2, r.mae!!, 0.0)
        assertEquals(10, r.heldMin)
        assertEquals(true, r.followedPlan.stopKept)
    }

    @Test
    fun openTrade_computesLivePtsMfeMaeAndHeldMin() {
        val day = "2026-12-24"
        val (_, ticks) = golden20261224Ticks()
        val goBarAt = istMs(day, "09:56:00")
        val confirmedAt = goBarAt + 60_000L
        val validUntil = confirmedAt + Plan.GO_VALID_MS
        val enteredAt = istMs(day, "09:57:30")
        val now = istMs(day, "10:07:30")

        val events = listOf(
            TradeEvent.Go(confirmedAt, goBarAt, Side.SHORT, 25400.0, 25390.6, 25405.0, 25360.6, validUntil),
            TradeEvent.Entered(enteredAt, Side.SHORT, 25390.6, 25405.0, 25360.6, goBarAt, onPlan = true)
        )
        val r = TradeLog.build(day, events, ticks, now = now).single()
        assertTrue(r.isOpen)
        assertEquals(TradeResult.OPEN, r.result)
        assertNull(r.pts)
        assertNotNull(r.livePts)
        assertEquals(10, r.heldMin)
        assertNotNull(r.mfe)
        assertNotNull(r.mae)
        assertTrue(r.mfe!! >= 0.0)
        assertTrue(r.mae!! <= 0.0)
        assertNull(r.followedPlan.stopKept)

        // verify livePts matches the last tick at/before now
        val lastSpot = ticks.last { it.t <= now }.spot
        val expectedLive = com.nifty50ops.watch.engine.r1(-(lastSpot - 25390.6))
        assertEquals(expectedLive, r.livePts!!, 0.0)
    }

    @Test
    fun lateEntry_andMultipleTradesADay_areFlagged() {
        val day = "2026-12-24"
        val barAt = istMs(day, "09:56:00")
        val confirmedAt = barAt + 60_000L
        val validUntil = confirmedAt + Plan.GO_VALID_MS
        val lateEntryAt = validUntil + 60_000L // 1 min after 3-min window closed
        val secondEntryAt = istMs(day, "11:00:00")

        val events = listOf(
            TradeEvent.Go(confirmedAt, barAt, Side.SHORT, 25400.0, 25390.6, 25405.0, 25360.6, validUntil),
            TradeEvent.Entered(lateEntryAt, Side.SHORT, 25388.0, 25405.0, 25360.6, barAt, onPlan = false),
            TradeEvent.Exit(lateEntryAt + 300_000L, 25380.0, "USER"),
            TradeEvent.Entered(secondEntryAt, Side.LONG, 25350.0, 25330.0, 25380.0, null, onPlan = false),
            TradeEvent.Exit(secondEntryAt + 180_000L, 25345.0, "USER")
        )
        val records = TradeLog.build(day, events, emptyList(), secondEntryAt + 200_000L)
        assertEquals(2, records.size)
        assertEquals(false, records[0].followedPlan.inWindow)
        assertFalse(records[0].followedPlan.oneTradeADay)
        assertFalse(records[0].followedPlan.allKept)
        assertTrue(records[0].timeline.first { it.kind == TimelineKind.ENTERED }.text.contains("late entry"))

        assertEquals(false, records[1].followedPlan.inWindow)
        assertFalse(records[1].followedPlan.oneTradeADay)
    }

    @Test
    fun timelineOrder_handlesShuffledInputEvents() {
        val day = "2026-12-24"
        val t0 = istMs(day, "09:56:00")
        val t1 = istMs(day, "09:57:00")
        val t2 = istMs(day, "09:58:00")
        val t3 = istMs(day, "10:02:00")
        val t4 = istMs(day, "10:12:00")
        val t5 = istMs(day, "10:15:00")

        val shuffled = listOf(
            TradeEvent.Exit(t5, 25360.0, "USER"),
            TradeEvent.Alert(t4, TradeAlertKind.TIME_CHECK, 25375.0, "Time check"),
            TradeEvent.Entered(t2, Side.SHORT, 25390.6, 25405.0, 25360.6, t0, onPlan = true),
            TradeEvent.Alert(t3, TradeAlertKind.STOP_TOUCHED, 25405.0, "Stop touched"),
            TradeEvent.Go(t1, t0, Side.SHORT, 25400.0, 25390.6, 25405.0, 25360.6, t1 + Plan.GO_VALID_MS)
        )
        val r = TradeLog.build(day, shuffled, emptyList(), t5).single()
        assertEquals(listOf(t1, t2, t3, t4, t5), r.timeline.map { it.at })
        assertEquals(
            listOf(TimelineKind.GO, TimelineKind.ENTERED, TimelineKind.ALERT, TimelineKind.ALERT, TimelineKind.EXIT),
            r.timeline.map { it.kind }
        )
        assertEquals(TradeAlertKind.STOP_TOUCHED, r.timeline[2].alertKind)
        assertEquals(TradeAlertKind.TIME_CHECK, r.timeline[3].alertKind)
    }

    @Test
    fun codecRoundTrip_allEventTypesAndMalformedLines() {
        val day = "2026-12-24"
        val barAt = istMs(day, "09:56:00")
        val events = listOf(
            TradeEvent.Go(barAt + 60_000L, barAt, Side.SHORT, 25400.0, 25390.6, 25405.0, 25360.6, barAt + 240_000L),
            TradeEvent.Skip(barAt + 120_000L, barAt, Side.SHORT, "not ready"),
            TradeEvent.Entered(barAt + 90_000L, Side.SHORT, 25390.6, 25405.0, 25360.6, barAt, onPlan = true),
            TradeEvent.Alert(barAt + 180_000L, TradeAlertKind.TRAIL_HIT, 25372.0, "TRAIL hit"),
            TradeEvent.Exit(barAt + 200_000L, 25371.5, "USER")
        )
        val lines = buildString {
            appendLine("")
            appendLine("{not valid json")
            appendLine("""{"type":"UNKNOWN","at":123}""")
            for (e in events) appendLine(TradeEventCodec.encodeLine(e))
        }
        val decoded = TradeEventCodec.decodeJsonl(lines)
        assertEquals(events, decoded)
    }
}
