package com.nifty50ops.watch.engine.manual

import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.Tick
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
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** The pre-trade routine on recorded days whose outcome is in TradingJournal (pre-trade-routine.md). */
class PreTradeRoutineTest {
    private val JsonElement?.d get() = if (this == null || this is JsonNull) null else jsonPrimitive.doubleOrNull
    private val cache = HashMap<String, List<Tick>>()
    private fun ticks(day: String) = cache.getOrPut(day) {
        readGolden("golden/$day.ticks.jsonl").lines().filter { it.isNotBlank() }.map {
            val o = Json.parseToJsonElement(it).jsonObject
            Tick(o["t"]!!.jsonPrimitive.longOrNull!!, o["spot"].d!!, o["oiLadder"]?.takeIf { e -> e !is JsonNull }?.jsonPrimitive?.content, o["open"].d, o["adv"].d, o["dec"].d)
        }
    }
    private fun at(day: String, hms: String): PreTradeState {
        val tk = ticks(day); val now = istEpochMs(day, hms)
        return PreTradeRoutine.read(tk, ManualEngine.snapshot(tk, now)?.rows ?: emptyList(), now)!!
    }

    @Test fun phasesFollowTheClock() {
        assertEquals(RoutinePhase.PRE_OPEN, at("2026-12-03", "09:10:00").phase)
        assertEquals(RoutinePhase.WATCH, at("2026-12-03", "09:18:00").phase)
        val s = at("2026-12-03", "09:22:00")
        assertEquals(RoutinePhase.SCENARIOS, s.phase)
        assertNull(s.bias)
        assertEquals(PreTradeRoutine.sideWarning(s, Side.LONG), "Before 09:25: scenarios are not entries.")
    }

    @Test fun scenariosAreFrozenAt0920WithBothSides() {
        val a = at("2026-12-03", "09:22:00"); val b = at("2026-12-03", "09:24:30")
        assertEquals(a.range, b.range); assertEquals(a.bull, b.bull); assertEquals(a.bear, b.bear)
        val r = assertNotNull(a.range)
        assertEquals(25811.05, r.high); assertEquals(25763.8, r.low)
        assertEquals(25700.0, a.floor); assertEquals(25800.0, a.ceiling)
        assertEquals(25805.0, a.bear!!.invalidAt) // ceiling + fail buffer
        assertEquals(25700.0, a.bear!!.target)
    }

    @Test fun losingLongDaysReadBearishAt0925() {
        // 2 and 3 Dec: LONGs taken against the tape lost; the 09:25 read says BEAR
        val d2 = at("2026-12-02", "09:40:00")
        assertEquals(Bias.BEAR, d2.bias); assertEquals(4, d2.reads.first().bear)
        assertEquals("Against your BEAR bias: skip, not a flip.", PreTradeRoutine.sideWarning(d2, Side.LONG))
        assertNull(PreTradeRoutine.sideWarning(d2, Side.SHORT))
        val d3 = at("2026-12-03", "09:27:00")
        assertEquals(Bias.BEAR, d3.bias); assertEquals(5, d3.reads.single().bear)
    }

    @Test fun mixedOpenStaysNoneThroughTheRescore() {
        // 4 Dec: chased a bounce at 09:27 with no plan; the routine says NONE at 09:25 and again at 09:30
        val s = at("2026-12-04", "09:35:00")
        assertEquals(listOf(Bias.NONE, Bias.NONE), s.reads.map { it.bias })
        assertEquals(Bias.NONE, s.bias)
        assertEquals("Bias is NONE: no side picked. Stand aside.", PreTradeRoutine.sideWarning(s, Side.LONG))
    }

    @Test fun noneAt0925IsRescoredAt0930() {
        // 1 Dec: the 26000 breakout that won reads BULL 4/0 at 09:30 after a mixed 09:25
        val s = at("2026-12-01", "09:35:00")
        assertEquals(listOf(Bias.NONE, Bias.BULL), s.reads.map { it.bias })
        assertEquals(Bias.BULL, s.bias)
    }

    @Test fun rescoreAt0945KeepsTheSideUnlessClearlyTheOtherWay() {
        val kept = at("2026-12-02", "09:50:00") // 09:45 reads 2/2: BEAR stays
        assertEquals(Bias.NONE, kept.reads.last().bias); assertEquals(Bias.BEAR, kept.bias)
        assertTrue(kept.headline.contains("at 09:25"), kept.headline)
        val picked = at("2026-12-15", "09:50:00") // NONE, NONE, then BEAR 4/1 at 09:45
        assertEquals(listOf(Bias.NONE, Bias.NONE, Bias.BEAR), picked.reads.map { it.bias })
        assertEquals(Bias.BEAR, picked.bias)
    }

    @Test fun confirmedSetupBefore0925IsFlaggedAsNotAnEntry() {
        val s = at("2026-12-15", "09:23:00")
        assertTrue(s.counter!!.startsWith("LONG CONFIRMED 09:22"), s.counter)
    }
}
