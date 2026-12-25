package com.nifty50ops.watch.engine

import com.nifty50ops.watch.data.SyncWire
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.Base64
import java.util.zip.GZIPInputStream
import java.util.zip.GZIPOutputStream
import kotlin.random.Random

/**
 * CROSS-DEVICE CONTRACT (SYNC_PROTOCOL.md v1), half 1 of 2.
 *  1. Writes the payloads the phone really sends (SyncWire, the code Sync.kt uses) to
 *     build/sync-contract/android.json; ml/syncContract.test.ts feeds them to the real Vercel handler
 *     (api/_opsRemote.js) and the Mac co-pilot's merge.
 *  2. If ml/syncContract.test.ts has run, applies the events the Mac really sends (build/sync-contract/mac.json)
 *     to the phone's engine on the recorded 12-24 session.
 * Run both halves: `npm run sync:contract` (repo root).
 */
class SyncWireContractTest {
    private val dir = File("build/sync-contract").apply { mkdirs() }
    private val at = 1798087020000L // 2026-12-24 09:27:00 IST
    private val ist = { hms: String -> java.time.LocalDateTime.parse("2026-12-24T$hms").atZone(java.time.ZoneId.of("Asia/Kolkata")).toInstant().toEpochMilli() }

    @Test
    fun writeAndroidPayloads_andApplyMacEvents() {
        val dev = "phone-contract-test"
        val rnd = Random(7)
        val jsonl = "{\"t\":${ist("09:15:30")},\"spot\":25490.45,\"oiLadder\":\"25400:93.6/67.4\"}\n{\"t\":${ist("09:16:00")},\"spot\":25488.0,\"oiLadder\":null}\n"
        val gz = ByteArrayOutputStream().also { o -> GZIPOutputStream(o).use { it.write(jsonl.toByteArray()) } }.toByteArray()
        val out = buildJsonObject {
            put("events", buildJsonArray {
                add(SyncWire.event("GO", SyncWire.go(Side.SHORT, 25400.0, 25390.6, 25405.0, 25360.6, ist("09:56:00")), ist("09:57:05"), dev, rnd))
                add(SyncWire.event("TRADE_OPEN", SyncWire.tradeOpen(Side.SHORT, 25390.6, 25405.0, 25360.6, ist("09:58:30")), ist("09:58:31"), dev, rnd))
                add(SyncWire.event("TRADE_OPEN", SyncWire.tradeOpen(Side.LONG, null, null, null, ist("11:00:00")), ist("11:00:01"), dev, rnd))
                add(SyncWire.event("TRADE_CLOSE", SyncWire.tradeClose(ist("11:00:00"), ist("11:20:00")), ist("11:20:01"), dev, rnd))
                // v1.2: GO_SKIP events (null reason and explicit reason)
                add(SyncWire.event("GO_SKIP", SyncWire.goSkip(Side.SHORT, ist("09:56:00"), null), ist("09:58:00"), dev, rnd))
                add(SyncWire.event("GO_SKIP", SyncWire.goSkip(Side.LONG, ist("10:05:00"), "late fill risk"), ist("10:06:10"), dev, rnd))
                // v1.1: a journal trade built exactly as the phone's journal screen does (engine + SyncWire)
                run {
                    val E = com.nifty50ops.watch.engine.manual.ManualEngine
                    val trip = E.pairRoundTrips(E.parseExecutedOrders("09:46:58 SELL NIFTY 1st w DEC 25750 PE NFO MIS 65 / 65 226.90 COMPLETE\n09:38:10 BUY NIFTY 1st w DEC 25750 PE NFO MIS 65 / 65 213.30 COMPLETE")).first()
                    val ex = com.nifty50ops.watch.engine.manual.Excursion(25772.0, 25735.0, 41.5, -3.2, 18)
                    val rules = E.scoreRules(trip, 1, 25800.0, 25772.0, true)
                    val feel = com.nifty50ops.watch.engine.manual.Feelings(2, 3, 2, "calm")
                    val row = E.journalRow("2026-12-24", 1, trip, ex, com.nifty50ops.watch.engine.manual.JournalOpts(81.23, "Fade the ceiling", 25800.0, "PLAN", E.rulesText(rules), "give the stop a number", feel))
                    add(SyncWire.event("JOURNAL_TRADE", SyncWire.journalTrade(trip, ex, 81.23, 25800.0, feel, "FADE", "Fade the ceiling", true, "PLAN", null, rules, "give the stop a number", row), ist("11:30:00"), dev, rnd))
                }
            })
            put("presence", buildJsonArray {
                add(SyncWire.presence(dev, at, SyncWire.feed(true, at - 4_000, 120), SyncWire.decision("WAITING", "No GO yet · nothing to do")))
                add(SyncWire.presence(dev, at, SyncWire.feed(false, null, 0), null)) // no decision: must be sent as null
            })
            put("ticks", SyncWire.ticks("2026-12-24", 2, Base64.getEncoder().encodeToString(gz)))
        }
        File(dir, "android.json").writeText(out.toString())
        assertTrue(File(dir, "android.json").length() > 100)

        // half 2: events the Mac produced (written by ml/syncContract.test.ts)
        val mac = File(dir, "mac.json")
        if (!mac.exists()) { println("SyncWireContractTest: mac.json not there yet — run `npm run sync:contract`"); return }
        val macEvents = Json.parseToJsonElement(mac.readText()).jsonObject["events"]!!.jsonArray.map { it.jsonObject }
        val ticks = GZIPInputStream(javaClass.getResourceAsStream("/golden/2026-12-24.ticks.jsonl.gz")!!).bufferedReader().readLines().filter { it.isNotBlank() }.map {
            val o = Json.parseToJsonElement(it).jsonObject
            fun d(k: String) = o[k]?.takeIf { e -> e !is JsonNull }?.jsonPrimitive?.doubleOrNull
            Tick(o["t"]!!.jsonPrimitive.longOrNull!!, d("spot")!!, o["oiLadder"]?.takeIf { e -> e !is JsonNull }?.jsonPrimitive?.content, d("open"), d("adv"), d("dec"))
        }
        val alerts = ArrayList<WatchAlert>()
        val w = Watcher(onAlert = { alerts += it })
        val cut = ticks.indexOfFirst { istMinutes(it.t) >= 9 * 60 + 45 }
        var now = 0L
        for (tk in ticks.subList(0, cut)) { now = tk.t + 3_000; w.onTick(tk, now) }
        val results = macEvents.map { SyncWire.apply(w, it, now) }
        println("SyncWireContractTest: applied ${macEvents.size} Mac events → $results")
        assertEquals("Mac GO adopted", SyncWire.Applied.GO, results[0])
        assertEquals("Mac GO levels", 25400.0, w.firstGo!!.wall, 0.0)
        assertEquals("one GO alarm from the adopted Mac GO", 1, alerts.count { it.kind == AlertKind.GO })
        assertEquals("Mac TRADE_OPEN adopted", SyncWire.Applied.TICKET, results[1])
        assertEquals("Mac TRADE_CLOSE closes it", SyncWire.Applied.TICKET, results[2])
        assertTrue("ticket closed", w.ticket!!.closed)
    }

    @Test
    fun goSkipContractShape_andReasonClamping() {
        val barAt = ist("09:56:00")
        val withNull = SyncWire.goSkip(Side.SHORT, barAt, null)
        assertEquals("SHORT", withNull["side"]!!.jsonPrimitive.content)
        assertEquals(barAt, withNull["barAt"]!!.jsonPrimitive.longOrNull)
        assertTrue(withNull["reason"] is JsonNull)

        val longReason = "x".repeat(250)
        val clamped = SyncWire.goSkip(Side.LONG, barAt, longReason)
        assertEquals("LONG", clamped["side"]!!.jsonPrimitive.content)
        assertEquals(200, clamped["reason"]!!.jsonPrimitive.content.length)

        val ev = SyncWire.event("GO_SKIP", withNull, ist("09:57:30"), "phone-test", Random(1))
        assertEquals("GO_SKIP", ev["type"]!!.jsonPrimitive.content)
        assertEquals(1, ev["v"]!!.jsonPrimitive.content.toInt())
        assertEquals("phone", ev["device"]!!.jsonPrimitive.content)
    }

    @Test
    fun iphoneBridgeShapesMatchContract() {
        val barAt = ist("09:56:00")
        val now = ist("09:57:05")
        val bridge = com.nifty50ops.watch.bridge.SyncBridge
        val goData = bridge.goDataJson(Side.SHORT, 25400.0, 25390.6, 25405.0, 25360.6, barAt)
        val goEv = Json.parseToJsonElement(bridge.eventJson("GO", goData, now, "iphone", "ios-contract")).jsonObject
        assertEquals("iphone", goEv["device"]!!.jsonPrimitive.content)
        assertEquals(1, goEv["v"]!!.jsonPrimitive.content.toInt())
        assertEquals("2026-12-24", goEv["day"]!!.jsonPrimitive.content)
        assertTrue(goEv["id"]!!.jsonPrimitive.content.startsWith("$now-iphone-"))

        val feed = bridge.feedJson(true, now - 4_000, 50)
        val presence = Json.parseToJsonElement(bridge.presenceJson("iphone", "ios-contract", now, feed, null, "ios")).jsonObject
        assertEquals("iphone", presence["device"]!!.jsonPrimitive.content)
        assertEquals("ios", presence["app"]!!.jsonPrimitive.content)
        assertTrue(presence["decision"] is JsonNull)

        // v1.2: the iPhone's ticks are stored apart from the Android phone's (ops:ticks:iphone:<day>)
        val ticks = Json.parseToJsonElement(bridge.ticksJson("2026-12-24", 1, "H4sI")).jsonObject
        assertEquals("iphone", ticks["device"]!!.jsonPrimitive.content)
        assertEquals("gzip-base64", ticks["encoding"]!!.jsonPrimitive.content)
    }
}
