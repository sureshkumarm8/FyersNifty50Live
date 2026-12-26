package com.nifty50ops.watch.engine.manual

import com.nifty50ops.watch.engine.DayDecision
import com.nifty50ops.watch.engine.DayState
import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.Tick
import com.nifty50ops.watch.engine.Watcher
import com.nifty50ops.watch.engine.istClock
import com.nifty50ops.watch.engine.istEpochMs
import com.nifty50ops.watch.engine.readGolden
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/** 15 Dec: the first GO (SHORT 09:26) went void; the panel gave more GOs at 11:48 and 14:45. */
class PanelGosTest {
    private val JsonElement?.d get() = if (this == null || this is JsonNull) null else jsonPrimitive.doubleOrNull
    private val day = "2026-12-15"
    private val ticks: List<Tick> by lazy {
        readGolden("golden/$day.ticks.jsonl").lines().filter { it.isNotBlank() }.map {
            val o = Json.parseToJsonElement(it).jsonObject
            Tick(o["t"]!!.jsonPrimitive.longOrNull!!, o["spot"].d!!, o["oiLadder"]?.takeIf { e -> e !is JsonNull }?.jsonPrimitive?.content, o["open"].d, o["adv"].d, o["dec"].d)
        }
    }

    private class Run(val w: Watcher, val now: Long, val gos: List<com.nifty50ops.watch.engine.FirstGo>)
    private fun run(hms: String, beforeEnd: (Watcher) -> Unit = {}): Run {
        val now = istEpochMs(day, hms)
        val tk = ticks.filter { it.t <= now }
        val w = Watcher(); tk.forEach { w.onTick(it, it.t + 3_000) }
        beforeEnd(w)
        val gos = PanelGos.list(ManualEngine.snapshot(tk, now)?.rows ?: emptyList()).filter { it.confirmedAt <= now }
        return Run(w, now, gos)
    }
    private fun Run.decide(skipped: Set<Long> = emptySet()): DayDecision = PanelGos.apply(now, w.decision(now), gos, skipped) { w.decision(now, it) }

    @Test fun listsEveryPanelGoNotOnlyTheFirst() {
        val r = run("15:00:00")
        assertEquals(listOf("SHORT 09:26", "SHORT 11:48", "SHORT 14:45"), r.gos.map { "${it.side} ${istClock(it.confirmedAt)}" })
        assertEquals(r.w.firstGo?.barAt, r.gos.first().barAt)
    }

    @Test fun missedFirstGoNoLongerEndsTheDay() {
        val r = run("09:40:00")
        assertEquals(DayState.MISSED, r.w.decision(r.now).state)
        val d = r.decide()
        assertEquals(DayState.WAITING, d.state)
        assertFalse(d.lines.any { "Close the app" in it }, d.lines.toString())
    }

    @Test fun laterPanelGoBecomesTheDecision() {
        val r = run("11:49:00")
        val d = r.decide()
        assertEquals(DayState.GO, d.state, d.title + " " + d.lines)
        assertEquals("11:48", istClock(d.go!!.confirmedAt))
        assertEquals(Side.SHORT, d.go!!.side)
        // skipped: back to waiting for the next one
        assertEquals(DayState.WAITING, r.decide(setOf(d.go!!.barAt)).state)
    }

    @Test fun tradeOnALaterPanelGoIsOnPlan() {
        val at = istEpochMs(day, "11:49:00")
        val r = run("11:55:00") { w ->
            val g = PanelGos.list(ManualEngine.snapshot(ticks.filter { it.t <= at }, at)?.rows ?: emptyList()).last()
            w.logTrade(g.side, g.entry, g.stop, g.target, at)
        }
        val d = r.decide()
        assertEquals(DayState.IN_TRADE, d.state)
        assertTrue(d.lines.any { it.startsWith("On plan") }, d.lines.toString())
    }
}
