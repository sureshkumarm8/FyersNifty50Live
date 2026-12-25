package com.nifty50ops.watch.engine

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.zip.GZIPInputStream

/**
 * Review tests for the sync merge rules on a REAL recorded session (2026-12-24, golden data):
 * the GO alarm rings once across local detection and adoption, an adopted GO's shadow is re-derived
 * over the day's bars, and goFromRemote reflects a replaced local GO.
 */
class SyncReviewTest {
    private fun day(d: String): List<Tick> =
        GZIPInputStream(javaClass.getResourceAsStream("/golden/$d.ticks.jsonl.gz")!!).bufferedReader().readLines().filter { it.isNotBlank() }.map {
            val o = Json.parseToJsonElement(it).jsonObject
            fun dbl(k: String) = o[k]?.takeIf { e -> e !is JsonNull }?.jsonPrimitive?.doubleOrNull
            Tick(o["t"]!!.jsonPrimitive.longOrNull!!, dbl("spot")!!, o["oiLadder"]?.takeIf { e -> e !is JsonNull }?.jsonPrimitive?.content, dbl("open"), dbl("adv"), dbl("dec"))
        }

    @Test
    fun localGoThenEarlierRemoteGo_ringsOnlyOnce() {
        val alerts = ArrayList<WatchAlert>()
        val w = Watcher(onAlert = { alerts += it })
        // feed the day until the local GO fires
        var now = 0L
        for (tk in day("2026-12-24")) {
            now = tk.t + 3_000
            w.onTick(tk, now)
            if (w.firstGo != null) break
        }
        val local = w.firstGo
        assertNotNull("12-24 has a local GO", local)
        assertEquals("local GO rang once", 1, alerts.count { it.kind == AlertKind.GO })
        // the Mac reports a GO one minute earlier, still inside its window → adopt, but no second alarm
        val adopted = w.adoptGo(Side.SHORT, local!!.wall, local.entry + 5, local.stop + 5, local.target + 5, local.barAt - 60_000, now)
        assertTrue("earlier remote GO adopted", adopted)
        assertEquals("today's GO is the earlier one", local.barAt - 60_000, w.firstGo!!.barAt)
        assertEquals("still exactly one GO alarm", 1, alerts.count { it.kind == AlertKind.GO })
        assertTrue("goFromRemote set when a remote GO replaced the local one", w.goFromRemote)
    }

    @Test
    fun adoptedGoOnly_ringsInsideItsWindow_onceOnly() {
        val alerts = ArrayList<WatchAlert>()
        val w = Watcher(onAlert = { alerts += it })
        val ticks = day("2026-12-24")
        // feed up to 09:45 IST (before the day's own 09:56 GO)
        val cut = ticks.indexOfFirst { istMinutes(it.t) >= 9 * 60 + 45 }
        var now = 0L
        for (tk in ticks.subList(0, cut)) { now = tk.t + 3_000; w.onTick(tk, now) }
        val barAt = (now / 60_000) * 60_000 - 60_000 // the bar that just closed
        assertTrue(w.adoptGo(Side.SHORT, 25400.0, 25390.0, 25405.0, 25360.0, barAt, now))
        assertEquals("adopted GO rings inside its window", 1, alerts.count { it.kind == AlertKind.GO })
        // a re-delivered (equal) event and a later one do not ring again
        assertFalse(w.adoptGo(Side.SHORT, 25400.0, 25390.0, 25405.0, 25360.0, barAt, now + 1_000))
        assertFalse(w.adoptGo(Side.LONG, 25300.0, 25310.0, 25295.0, 25340.0, barAt + 120_000, now + 2_000))
        assertEquals(1, alerts.count { it.kind == AlertKind.GO })
        // the day's own 09:56 confirmation later is NOT a new GO (first GO of the day already set)
        for (tk in ticks.subList(cut, ticks.size)) { now = tk.t + 3_000; w.onTick(tk, now) }
        assertEquals("first GO stays the adopted one", barAt, w.firstGo!!.barAt)
        assertEquals("no second alarm all day", 1, alerts.count { it.kind == AlertKind.GO })
    }

    @Test
    fun adoptingAfterTheFact_reDerivesTheShadowOverTheDaysBars() {
        val w = Watcher()
        val ticks = day("2026-12-24")
        for (tk in ticks) w.onTick(tk, tk.t + 3_000)
        // a GO at 09:40 from the other device, levels from the actual 09:40 bar: SHORT 30 pts on a day that fell ~200
        val bar = w.bars.first { istMinutes(it.t) == 9 * 60 + 40 }
        val entry = bar.c
        val now = ticks.last().t + 3_000 // long after the window: adopt silently, outcome for the record
        assertTrue(w.adoptGo(Side.SHORT, 25400.0, entry, entry + 30, entry - 30, bar.t, now))
        val s = w.shadow!!
        assertFalse("shadow stepped over the day's bars", s.open)
        assertNotNull("shadow has a result", s.result)
        assertEquals("shadow is for the adopted GO", bar.t, s.entryT)
        assertNotNull("today's GO carries the outcome", w.firstGo!!.outcome)
        assertEquals(s.result, w.firstGo!!.outcome!!.result)
    }
}
