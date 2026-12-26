package com.nifty50ops.watch.bridge

import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.Tick
import com.nifty50ops.watch.engine.Watcher
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class SyncBridgeTest {
    private val at = 1_798_086_425_000L // 2026-12-24 09:57:05 IST
    private val barAt = 1_798_086_360_000L // 2026-12-24 09:56:00 IST

    @Test
    fun buildsIphoneEventEnvelopeAndDataShapes() {
        val goData = SyncBridge.goDataJson(Side.SHORT, 25400.0, 25390.6, 25405.0, 25360.6, barAt)
        val ev = SyncBridge.eventJsonSeeded("GO", goData, at, "iphone", "ios-abc", seed = 7)
        val obj = Json.parseToJsonElement(ev).jsonObject
        assertEquals(1, obj["v"]!!.jsonPrimitive.int)
        assertEquals("iphone", obj["device"]!!.jsonPrimitive.content)
        assertEquals("ios-abc", obj["deviceId"]!!.jsonPrimitive.content)
        assertEquals("2026-12-24", obj["day"]!!.jsonPrimitive.content)
        assertEquals(at, obj["at"]!!.jsonPrimitive.long)
        assertEquals("GO", obj["type"]!!.jsonPrimitive.content)
        assertTrue(obj["id"]!!.jsonPrimitive.content.startsWith("$at-iphone-"))
        assertEquals("ios-abc", SyncBridge.eventDeviceId(ev))
        assertEquals(obj["id"]!!.jsonPrimitive.content, SyncBridge.eventId(ev))

        val env = Json.parseToJsonElement(SyncBridge.eventEnvelopeJson(ev)).jsonObject
        assertEquals("GO", env["event"]!!.jsonObject["type"]!!.jsonPrimitive.content)
    }

    @Test
    fun buildsTradeAndGoSkipDataAndClampsReason() {
        val open = Json.parseToJsonElement(
            SyncBridge.tradeOpenDataJson(Side.LONG, 25400.0, 25380.0, 25440.0, at)
        ).jsonObject
        assertEquals("LONG", open["side"]!!.jsonPrimitive.content)
        assertEquals(at, open["loggedAt"]!!.jsonPrimitive.long)

        val close = Json.parseToJsonElement(SyncBridge.tradeCloseDataJson(at, at + 60_000)).jsonObject
        assertEquals(at, close["loggedAt"]!!.jsonPrimitive.long)
        assertEquals(at + 60_000, close["closedAt"]!!.jsonPrimitive.long)

        val skipNull = Json.parseToJsonElement(SyncBridge.goSkipDataJson(Side.SHORT, barAt, null)).jsonObject
        assertTrue(skipNull["reason"] is JsonNull)

        val skipLong = Json.parseToJsonElement(
            SyncBridge.goSkipDataJson(Side.SHORT, barAt, "r".repeat(250))
        ).jsonObject
        assertEquals(200, skipLong["reason"]!!.jsonPrimitive.content.length)
    }

    @Test
    fun buildsPresenceWithNullOrObjectDecisionAndTicksWithPhoneDevice() {
        val feed = SyncBridge.feedJson(true, at - 4_000, 42)
        val dec = SyncBridge.decisionJson("WAITING", "No GO yet")
        val p1 = Json.parseToJsonElement(
            SyncBridge.presenceJson("iphone", "ios-1", at, feed, dec, "ios")
        ).jsonObject
        assertEquals("iphone", p1["device"]!!.jsonPrimitive.content)
        assertEquals("ios", p1["app"]!!.jsonPrimitive.content)
        assertEquals("WAITING", p1["decision"]!!.jsonObject["state"]!!.jsonPrimitive.content)

        val p2 = Json.parseToJsonElement(
            SyncBridge.presenceJson("iphone", "ios-1", at, feed, null, "ios")
        ).jsonObject
        assertTrue(p2["decision"] is JsonNull)

        val ticks = Json.parseToJsonElement(SyncBridge.ticksJson("2026-12-24", 12, "H4sI")).jsonObject
        assertEquals("iphone", ticks["device"]!!.jsonPrimitive.content)
        assertEquals("gzip-base64", ticks["encoding"]!!.jsonPrimitive.content)
        assertEquals(12, ticks["count"]!!.jsonPrimitive.int)
    }

    @Test
    fun applyEventAdoptsGoTradeCloseAndSkip() {
        val w = Watcher()
        w.onTick(Tick(at - 5_000, 25392.0, null, 25410.0, 20.0, 28.0), at)

        val goEv = SyncBridge.eventJson(
            "GO",
            SyncBridge.goDataJson(Side.SHORT, 25400.0, 25390.6, 25405.0, 25360.6, barAt),
            at,
            "mac",
            "mac-host"
        )
        assertEquals("GO", SyncBridge.applyEvent(w, goEv, at))
        assertNotNull(w.firstGo)
        assertEquals(25400.0, w.firstGo!!.wall)

        // Duplicate GO with same barAt is ignored
        assertEquals("NONE", SyncBridge.applyEvent(w, goEv, at))

        // Skip applies before trade
        val skipEv = SyncBridge.eventJson(
            "GO_SKIP",
            SyncBridge.goSkipDataJson(Side.SHORT, barAt, "busy"),
            at + 1_000,
            "mac",
            "mac-host"
        )
        assertEquals("SKIP", SyncBridge.applyEvent(w, skipEv, at + 1_000))
        assertEquals(barAt, w.goSkippedBarAt)

        // Trade open + close on a fresh watcher
        val w2 = Watcher()
        val openEv = SyncBridge.eventJson(
            "TRADE_OPEN",
            SyncBridge.tradeOpenDataJson(Side.SHORT, 25390.6, 25405.0, 25360.6, at),
            at + 2_000,
            "phone",
            "android-1"
        )
        assertEquals("TICKET", SyncBridge.applyEvent(w2, openEv, at + 2_000))
        assertNotNull(w2.ticket)
        assertFalse(w2.ticket!!.closed)

        val closeEv = SyncBridge.eventJson(
            "TRADE_CLOSE",
            SyncBridge.tradeCloseDataJson(at, at + 30_000),
            at + 30_000,
            "phone",
            "android-1"
        )
        assertEquals("TICKET", SyncBridge.applyEvent(w2, closeEv, at + 30_000))
        assertTrue(w2.ticket!!.closed)

        // Malformed JSON never throws
        assertEquals("NONE", SyncBridge.applyEvent(w2, "{bad json", at))
    }

    @Test
    fun presenceLiveHelperChecksAgeAndFeedLive() {
        val fresh = SyncBridge.presenceJson("mac", "mac-1", at, SyncBridge.feedJson(true, at - 2_000, 10), null, "mac")
        assertTrue(SyncBridge.isPresenceLive(fresh, at + 30_000))
        assertFalse(SyncBridge.isPresenceLive(fresh, at + 90_001))
        assertEquals(at, SyncBridge.presenceAt(fresh))

        val idle = SyncBridge.presenceJson("phone", "p-1", at, SyncBridge.feedJson(false, null, 0), null, "android")
        assertFalse(SyncBridge.isPresenceLive(idle, at + 1_000))
        assertNull(SyncBridge.presenceAt(null))
    }
}
