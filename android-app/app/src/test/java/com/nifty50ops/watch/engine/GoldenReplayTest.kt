package com.nifty50ops.watch.engine

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.zip.GZIPInputStream

/**
 * The Kotlin engine must reproduce the TypeScript co-pilot exactly on recorded days.
 * Data: scripts/exportAndroidGolden.ts (run from the repo root after any rule change).
 */
class GoldenReplayTest {
    private fun res(name: String) = javaClass.getResourceAsStream("/golden/$name") ?: error("missing golden/$name - run scripts/exportAndroidGolden.ts")
    private val JsonElement?.d: Double? get() = if (this == null || this is JsonNull) null else jsonPrimitive.doubleOrNull
    private val JsonElement?.l: Long? get() = if (this == null || this is JsonNull) null else jsonPrimitive.longOrNull
    private val JsonElement?.s: String? get() = if (this == null || this is JsonNull) null else jsonPrimitive.content

    private fun loadTicks(day: String): List<Tick> =
        GZIPInputStream(res("$day.ticks.jsonl.gz")).bufferedReader().readLines().filter { it.isNotBlank() }.map {
            val o = Json.parseToJsonElement(it).jsonObject
            Tick(o["t"].l!!, o["spot"].d!!, o["oiLadder"].s, o["open"].d, o["adv"].d, o["dec"].d)
        }

    private fun same(a: Double?, b: Double?) = (a == null && b == null) || (a != null && b != null && Math.abs(a - b) < 1e-9)

    private fun replayDay(day: String): List<String> {
        val exp = Json.parseToJsonElement(res("$day.expected.json").bufferedReader().readText()).jsonObject
        val w = Watcher()
        val timeline = ArrayList<Pair<String, String>>()
        val timelineAt = ArrayList<Long>()
        for (tk in loadTicks(day)) {
            val now = tk.t + 3_000
            w.onTick(tk, now)
            val d = w.decision(now)
            if (timeline.isEmpty() || timeline.last() != d.state.name to d.title) { timeline.add(d.state.name to d.title); timelineAt.add(now) }
        }
        val problems = ArrayList<String>()

        // every setup event, in order, with its plan
        val evs = exp["events"]!!.jsonArray
        // the co-pilot keeps all events in its journal; the watcher keeps the last 500 in memory
        val mine = w.events
        val expected = if (evs.size > mine.size) evs.drop(evs.size - mine.size) else evs
        if (evs.size > 500 && mine.size != 500) problems += "kept ${mine.size} events"
        if (evs.size <= 500 && evs.size != mine.size) problems += "events: expected ${evs.size}, got ${mine.size}"
        for ((i, e) in expected.withIndex()) {
            val m = mine.getOrNull(i) ?: break
            val o = e.jsonObject
            val ok = o["t"].l == m.t && o["side"].s == m.side.name && o["stage"].s == m.stage.name && same(o["wall"].d, m.wall) && same(o["spot"].d, m.spot)
            val p = o["plan"]
            val planOk = if (p == null || p is JsonNull) m.plan == null else {
                val q = p.jsonObject; val mp = m.plan
                mp != null && same(q["entry"].d, mp.entry) && same(q["stop"].d, mp.stop) && same(q["target"].d, mp.target) &&
                    same(q["room"].d, mp.room) && q["roomOk"]!!.jsonPrimitive.booleanOrNull == mp.roomOk &&
                    q["targetCapped"]!!.jsonPrimitive.booleanOrNull == mp.targetCapped && q["stopCapped"]!!.jsonPrimitive.booleanOrNull == mp.stopCapped &&
                    (q["wallDefended"].let { if (it == null || it is JsonNull) null else it.jsonPrimitive.booleanOrNull }) == mp.wallDefended
            }
            if (!ok || !planOk) { problems += "event $i: expected $o, got $m"; break }
        }

        // today's GO
        val g = exp["firstGo"]
        val mg = w.firstGo
        if (g == null || g is JsonNull) { if (mg != null) problems += "GO: expected none, got $mg" }
        else {
            val o = g.jsonObject
            if (mg == null || o["side"].s != mg.side.name || !same(o["wall"].d, mg.wall) || o["barAt"].l != mg.barAt ||
                !same(o["entry"].d, mg.entry) || !same(o["stop"].d, mg.stop) || !same(o["target"].d, mg.target)) problems += "GO: expected $o, got $mg"
        }

        // shadow outcome
        val sh = exp["shadow"]
        if (sh != null && sh !is JsonNull) {
            val o = sh.jsonObject; val ms = w.shadow
            if (ms == null || o["result"].s != ms.result?.name || !same(o["points"].d, ms.points) || o["exitT"].l != ms.exitT) problems += "shadow: expected $o, got $ms"
        } else if (w.shadow != null) problems += "shadow: expected none, got ${w.shadow}"

        // decision timeline (state + title, and the clock it changed at)
        val tl = exp["timeline"]!!.jsonArray
        if (tl.size != timeline.size) problems += "timeline: expected ${tl.size} changes, got ${timeline.size}"
        for ((i, e) in tl.withIndex()) {
            val o = e.jsonObject
            if (i >= timeline.size) break
            if (o["state"].s != timeline[i].first || o["title"].s != timeline[i].second || o["at"].l != timelineAt[i]) {
                problems += "timeline $i: expected ${o["state"].s} '${o["title"].s}' at ${o["at"].l}, got ${timeline[i]} at ${timelineAt[i]}"; break
            }
        }
        val goTxt = mg?.let { "${it.side} ${num(it.wall)} ${istClock(it.barAt)} → ${it.outcome?.result ?: "open"} ${it.outcome?.points ?: ""}" } ?: "no GO"
        println("$day: ${mine.size} events, $goTxt, ${timeline.size} decision changes${if (problems.isEmpty()) " ✓" else " ✗"}")
        return problems
    }

    @Test
    fun everyRecordedDayMatchesTheTypeScriptCopilot() {
        val days = Json.parseToJsonElement(res("index.json").bufferedReader().readText()).jsonArray.map { it.jsonPrimitive.content }
        assertTrue("no golden days", days.isNotEmpty())
        val all = days.flatMap { d -> replayDay(d).map { "$d: $it" } }
        assertEquals("mismatches:\n" + all.joinToString("\n"), 0, all.size)
    }
}
